import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

const vapidPublicKey = process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '';
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';
const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:admin@delixa.com';

if (vapidPublicKey && vapidPrivateKey) {
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
}

export function initPushService(supabaseUrl: string, supabaseServiceKey: string) {
  if (!vapidPublicKey || !vapidPrivateKey || !supabaseUrl || !supabaseServiceKey) {
    console.log('[Push Service] Not initialized. Missing VAPID keys or Supabase URL/Key.');
    return;
  }

  console.log('[Push Service] Initialized and listening for new notifications...');

  const dbClient = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  dbClient
    .channel('backend-push-notifications')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications' },
      async (payload) => {
        const newNotif = payload.new;
        if (!newNotif || newNotif.read) return;

        try {
          // Find subscriptions for the recipient
          let query = dbClient.from('push_subscriptions').select('*').eq('company_id', newNotif.company_id);

          if (newNotif.recipient_role === 'courier' && newNotif.recipient_courier_id) {
            query = query.eq('courier_id', newNotif.recipient_courier_id);
          } else if (newNotif.recipient_role === 'admin') {
            // Need to find all admin subscriptions for this company
            // But since push_subscriptions stores auth_user_id, we can just send to admins of the company.
            // For now, if it's admin, we find subscriptions where courier_id is null and company_id matches.
            query = query.is('courier_id', null);
          } else {
            return;
          }

          const { data: subs, error } = await query;
          if (error || !subs || subs.length === 0) return;

          const pushPayload = JSON.stringify({
            title: newNotif.title,
            message: newNotif.message,
            url: newNotif.order_id ? `/courier/orders/${newNotif.order_id}` : '/'
          });

          for (const sub of subs) {
            try {
              const pushSubscription = {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.p256dh,
                  auth: sub.auth
                }
              };
              await webpush.sendNotification(pushSubscription, pushPayload);
            } catch (err: any) {
              if (err.statusCode === 404 || err.statusCode === 410) {
                console.log(`[Push Service] Deleting expired subscription ${sub.id}`);
                await dbClient.from('push_subscriptions').delete().eq('id', sub.id);
              } else {
                console.error(`[Push Service] Failed to send push to ${sub.id}:`, err);
              }
            }
          }
        } catch (err) {
          console.error('[Push Service] Error processing notification event:', err);
        }
      }
    )
    .subscribe();
}
