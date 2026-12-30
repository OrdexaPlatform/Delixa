import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

const VAPID_PUBLIC_KEY_FALLBACK = 'BMfSZMUnMzXEZtcw3drSTQNi9n8kJ3FY7-x1TpXrexJs5VtwOgYIPCB1SRT7fDblqk60-y3ANmk1LbtGNt4iqA8';
const vapidPublicKey = process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY_FALLBACK;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';
const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:admin@delixa.com';

let vapidReady = false;
if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  vapidReady = true;
}

export interface PushNotificationRow {
  id?: string;
  company_id: string;
  title: string;
  message: string;
  recipient_role?: string | null;
  recipient_courier_id?: string | null;
  order_id?: string | null;
  read?: boolean | null;
}

/**
 * Sends a Web Push message to every device subscribed for this notification's
 * recipient. Called directly from the API when a notification row is created
 * (see POST /api/push/send), so it does not depend on a long-lived realtime
 * listener surviving in a serverless function.
 */
export async function sendPushForNotification(
  supabaseUrl: string,
  supabaseServiceKey: string,
  notification: PushNotificationRow
): Promise<{ sent: number; skipped: string }> {
  if (!vapidReady) return { sent: 0, skipped: 'missing_vapid_keys' };
  if (!supabaseUrl || !supabaseServiceKey) return { sent: 0, skipped: 'missing_supabase_config' };
  if (!notification || !notification.company_id) return { sent: 0, skipped: 'no_notification' };
  if (notification.read) return { sent: 0, skipped: 'already_read' };

  const dbClient = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let query = dbClient.from('push_subscriptions').select('*').eq('company_id', notification.company_id);

  if (notification.recipient_role === 'courier' && notification.recipient_courier_id) {
    query = query.eq('courier_id', notification.recipient_courier_id);
  } else if (notification.recipient_role === 'admin') {
    query = query.is('courier_id', null);
  } else {
    return { sent: 0, skipped: 'unknown_recipient_role' };
  }

  const { data: subs, error } = await query;
  if (error) return { sent: 0, skipped: `query_error:${error.message}` };
  if (!subs || subs.length === 0) return { sent: 0, skipped: 'no_subscriptions' };

  const payload = JSON.stringify({
    title: notification.title,
    body: notification.message,
    message: notification.message,
    url: notification.order_id ? `/courier/orders/${notification.order_id}` : '/courier/dashboard',
    notificationId: notification.id,
  });

  let sent = 0;
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload
      );
      sent += 1;
    } catch (err: any) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await dbClient.from('push_subscriptions').delete().eq('id', sub.id);
      } else {
        console.error(`[Push] send failed for subscription ${sub.id}:`, err?.statusCode || err?.message || err);
      }
    }
  }

  return { sent, skipped: sent ? '' : 'all_failed' };
}

export function pushServiceStatus() {
  return { vapidReady };
}

/**
 * Kept for backwards compatibility with server.ts. The realtime listener is a
 * best-effort extra: the authoritative path is POST /api/push/send, called by
 * the notify_push_webhook database trigger when a notification row is inserted.
 */
export function initPushService(supabaseUrl: string, supabaseServiceKey: string) {
  if (!vapidReady) {
    console.log('[Push] Not initialized. Missing VAPID keys.');
    return;
  }
  if (!supabaseUrl || !supabaseServiceKey) {
    console.log('[Push] Not initialized. Missing Supabase config.');
    return;
  }
  console.log('[Push] Ready. Sends are triggered by the notifications webhook.');
}

export function vapidPublicKeyForClient(): string | null {
  return vapidPublicKey || null;
}

/**
 * Push to the super admin devices (the DELIXA admin PWA). Subscriptions are
 * stored per device; dead endpoints are removed on 404/410.
 */
export async function sendSuperAdminPush(
  supabaseUrl: string,
  supabaseServiceKey: string,
  payload: { title: string; body: string; url?: string }
): Promise<{ sent: number; skipped?: string; results?: any[] }> {
  if (!vapidReady) return { sent: 0, skipped: 'missing_vapid_keys' };
  if (!supabaseUrl || !supabaseServiceKey) return { sent: 0, skipped: 'missing_supabase_config' };
  const db = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: subs, error } = await db.from('super_admin_push_subscriptions').select('*');
  if (error) return { sent: 0, skipped: `query_error:${error.message}` };
  if (!subs || subs.length === 0) return { sent: 0, skipped: 'no_subscriptions' };

  const url = payload.url || '/super-admin/payments';
  const body = JSON.stringify({
    // Both shapes: the service worker reads title/message, and Chrome's own
    // fallback renderer reads notification.title/body if the SW is asleep.
    title: payload.title,
    message: payload.body,
    body: payload.body,
    url,
    tag: 'delixa-admin-payment',
    notification: {
      title: payload.title,
      body: payload.body,
      icon: '/super-admin-192.png',
      badge: '/super-admin-192.png',
      data: { url },
    },
    data: { url },
    fcm_options: { link: url },
  });

  let sent = 0;
  const results: any[] = [];
  for (const sub of subs) {
    const tail = String(sub.endpoint || '').slice(-24);
    try {
      const resp: any = await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        body,
        { TTL: 3600, urgency: 'high' }
      );
      sent += 1;
      results.push({ endpointTail: tail, status: resp?.statusCode ?? 201, ok: true });
    } catch (e: any) {
      const status = e?.statusCode || 0;
      results.push({ endpointTail: tail, status, ok: false, error: e?.body || e?.message || 'send failed' });
      if (status === 404 || status === 410) {
        await db.from('super_admin_push_subscriptions').delete().eq('endpoint', sub.endpoint);
      } else {
        console.warn('[Push] admin send failed:', status || e?.message);
      }
    }
  }
  return { sent, results, subscriptions: subs.length };
}
