import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Download, Smartphone, X } from 'lucide-react';
import { useSuperAdmin } from '../../contexts/SuperAdminContext';
import { safeFetchJson } from '../../utils/apiClient';

const urlBase64ToUint8Array = (base64String: string) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
};

/**
 * Admin PWA bar: installs the app on the phone's home screen and turns on real
 * push notifications for new payment requests. iPhone only supports web push
 * after the app is added to the home screen, so the bar explains that path
 * instead of failing silently.
 */
export const AdminPwaBar: React.FC = () => {
  const { token } = useSuperAdmin();
  const [installEvent, setInstallEvent] = useState<any>(null);
  const [installed, setInstalled] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );
  const [busy, setBusy] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as any).standalone === true;

  useEffect(() => {
    setInstalled(standalone);

    // The app shell ships its own manifest; on /super-admin the admin one has to
    // win, otherwise the phone installs the merchant app instead.
    const existingManifest = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
    const previousManifestHref = existingManifest?.href || null;
    let manifest = existingManifest;
    if (manifest) {
      manifest.href = '/super-admin-manifest.webmanifest';
    } else {
      manifest = document.createElement('link');
      manifest.rel = 'manifest';
      manifest.href = '/super-admin-manifest.webmanifest';
      document.head.appendChild(manifest);
    }
    const theme = document.createElement('meta');
    theme.name = 'theme-color';
    theme.content = '#0f172a';
    document.head.appendChild(theme);
    const appleCapable = document.createElement('meta');
    appleCapable.name = 'apple-mobile-web-app-capable';
    appleCapable.content = 'yes';
    document.head.appendChild(appleCapable);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/super-admin-sw.js', { scope: '/super-admin' })
        .then(async () => {
          try {
            const reg = await navigator.serviceWorker.ready;
            const sub = await reg.pushManager.getSubscription();
            if (!sub) return;
            const res = await safeFetchJson<any>(
              `/api/super-admin/push/status?endpoint=${encodeURIComponent(sub.endpoint)}`,
              { headers: { Authorization: `Bearer ${token}` } }
            );
            if (res.ok && res.data?.success) {
              setSubscribed(!!res.data.thisDevice);
              const row = res.data.thisDeviceRow || {};
              const last = row.last_seen_at || row.lastSeenAt;
              const lastTxt = last
                ? new Date(last).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                : 'لسه مجاش';
              setDeviceInfo(`${res.data.subscriptions || 0} جهاز مسجّل — آخر إشعار وصل: ${lastTxt}`);
            }
          } catch {
            /* status check is best-effort */
          }
        })
        .catch((err) => console.warn('[AdminPWA] service worker failed:', err));
    }

    const onPrompt = (event: any) => {
      event.preventDefault();
      setInstallEvent(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setMessage('تم تثبيت تطبيق الإدارة. افتحه من الشاشة الرئيسية وفعّل الإشعارات.');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      if (existingManifest && previousManifestHref) existingManifest.href = previousManifestHref;
      else manifest?.remove();
      theme.remove();
      appleCapable.remove();
    };
  }, []);

  const install = async () => {
    if (!installEvent) {
      setMessage(
        isIOS
          ? 'على الآيفون: اضغط زر المشاركة (□↑) تحت، واختار «إضافة إلى الشاشة الرئيسية»، وبعدها افتح التطبيق من الأيقونة.'
          : 'من قائمة المتصفح اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'
      );
      return;
    }
    installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice?.outcome === 'accepted') setInstalled(true);
    setInstallEvent(null);
  };

  const enableNotifications = async () => {
    setBusy(true);
    setMessage(null);
    setTestResult(null);
    try {
      if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
        setMessage('المتصفح ده مش بيدعم الإشعارات.');
        return;
      }
      if (isIOS && !standalone) {
        setMessage('الإشعارات على الآيفون بتشتغل بعد تثبيت التطبيق: اضغط مشاركة ← «إضافة إلى الشاشة الرئيسية»، وبعدها افتح التطبيق من الأيقونة وفعّل الإشعارات من هنا.');
        return;
      }
      // Permission may already be granted from an earlier attempt that never
      // saved a subscription. Never stop at the permission alone.
      let perm = Notification.permission;
      if (perm === 'default') perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        setMessage(
          perm === 'denied'
            ? 'الإشعارات مرفوضة. افتح إعدادات الموقع في المتصفح وفعّل الإشعارات، وبعدها اضغط تاني.'
            : 'المتصفح ما أكدش إذن الإشعارات. اضغط «السماح» في الرسالة اللي بتظهر، أو فعّلها من إعدادات الموقع.'
        );
        return;
      }

      // On iOS the freshly installed app may not have an active worker yet, and
      // navigator.serviceWorker.ready would then hang forever (this is exactly
      // how an "enabled" button ends up with no subscription row). Register and
      // fall back to the registration itself after a short wait.
      let reg: ServiceWorkerRegistration;
      try {
        const registered = await navigator.serviceWorker.register('/super-admin-sw.js', { scope: '/super-admin' });
        reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<ServiceWorkerRegistration>((resolve) => setTimeout(() => resolve(registered), 4000)),
        ]);
      } catch (swErr: any) {
        setMessage(`تعذر تشغيل خدمة الإشعارات على المتصفح ده: ${swErr?.message || swErr}`);
        return;
      }
      const keyRes = await safeFetchJson<any>('/api/super-admin/push/public-key', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const publicKey = keyRes.ok ? keyRes.data?.public_key : null;
      if (!publicKey) {
        setMessage(keyRes.data?.error || 'الإشعارات غير مهيأة على السيرفر.');
        return;
      }

      let subscription = await reg.pushManager.getSubscription();
      if (subscription) {
        // A subscription made with another key can never be delivered to; if the
        // server does not know this endpoint, rebuild it from scratch.
        const known = await safeFetchJson<any>(
          `/api/super-admin/push/status?endpoint=${encodeURIComponent(subscription.endpoint)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!known.ok || !known.data?.thisDevice) {
          try { await subscription.unsubscribe(); } catch { /* ignore */ }
          subscription = null;
        }
      }
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const saved = await safeFetchJson<any>('/api/super-admin/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      if (!saved.ok || !saved.data?.success) {
        setSubscribed(false);
        setMessage(saved.data?.error || 'تعذر حفظ الاشتراك، جرب تاني.');
        return;
      }

      // Confirm on the server that this exact device is stored.
      const check = await safeFetchJson<any>(
        `/api/super-admin/push/status?endpoint=${encodeURIComponent(subscription.endpoint)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const ok = !!(check.ok && check.data?.thisDevice);
      setSubscribed(ok);
      if (check.ok && check.data?.success) setDeviceInfo(`${check.data.subscriptions || 0} جهاز مسجّل`);
      setMessage(
        ok
          ? 'تم ربط الجهاز ده بالإشعارات فعليًا — جرّب «إشعار تجريبي» فوق.'
          : 'الجهاز اتسجل عند المتصفح بس السيرفر ما استلموش. اضغط تاني أو افتح التطبيق من الشاشة الرئيسية.'
      );
    } catch (err: any) {
      setSubscribed(false);
      setMessage(err?.message || 'تعذر تفعيل الإشعارات.');
    } finally {
      setBusy(false);
    }
  };

  const sendTestPush = async () => {
    setBusy(true);
    setTestResult(null);
    try {
      const res = await safeFetchJson<any>('/api/super-admin/push/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: 'DELIXA — إشعار تجريبي',
          body: 'لو الإشعار ده وصل، الإشعارات شغالة على الجهاز ده.',
        }),
      });
      if (!res.ok || !res.data?.success) {
        setTestResult(res.data?.error || 'تعذر إرسال الإشعار.');
        return;
      }
      const results = res.data.results || [];
      const okCount = results.filter((r: any) => r.ok).length;
      setTestResult(
        results.length === 0
          ? 'مفيش أي جهاز مسجّل على السيرفر.'
          : `خدمة الإشعارات قبلت ${okCount} من ${results.length} جهاز (${results.map((r: any) => r.status).join(' / ')}).`
      );
    } catch (e: any) {
      setTestResult(e?.message || 'تعذر إرسال الإشعار.');
    } finally {
      setBusy(false);
    }
  };

  if (dismissed) return null;

  const notificationsOn = subscribed;
  const permissionOnly = permission === 'granted' && !subscribed;

  return (
    <div className="mb-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2 text-xs text-slate-600">
        <Smartphone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
        <div className="space-y-1">
          <div className="font-bold text-slate-900">تطبيق الإدارة على موبايلك</div>
          <div>
            {installed
              ? 'التطبيق مثبت. فعّل الإشعارات عشان يجيلك تنبيه فور وصول طلب دفع.'
              : isIOS
                ? 'على الآيفون: مشاركة ← «إضافة إلى الشاشة الرئيسية»، وبعدها فعّل الإشعارات من التطبيق نفسه.'
                : 'ثبّت التطبيق على الشاشة الرئيسية وفعّل الإشعارات.'}
          </div>
          {message && <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">{message}</div>}
          {testResult && <div className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">{testResult}</div>}
          {subscribed && deviceInfo && <div className="text-[11px] text-emerald-700">{deviceInfo}</div>}
          <div className="text-[10.5px] text-slate-400">
            الحالة: إذن {permission === 'granted' ? 'ممنوح' : permission === 'denied' ? 'مرفوض' : 'غير مطلوب'} · {standalone ? 'تطبيق مثبت' : 'متصفح'} · {subscribed ? 'الجهاز مربوط بالسيرفر' : 'الجهاز غير مربوط'}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!installed && (
          <button
            onClick={install}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" /> تثبيت التطبيق
          </button>
        )}
        {subscribed && (
          <button
            onClick={sendTestPush}
            disabled={busy}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 disabled:opacity-60"
          >
            <Bell className="w-3.5 h-3.5" /> إشعار تجريبي
          </button>
        )}
        <button
          onClick={enableNotifications}
          disabled={busy || notificationsOn}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
            notificationsOn
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
              : permissionOnly
                ? 'bg-amber-500 hover:bg-amber-400 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          } disabled:opacity-70`}
        >
          {notificationsOn ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
          {notificationsOn ? 'الإشعارات مفعّلة' : permissionOnly ? 'إعادة ربط الإشعارات' : 'تفعيل الإشعارات'}
        </button>
        <button onClick={() => setDismissed(true)} className="p-1.5 rounded-lg hover:bg-slate-100" aria-label="إغلاق">
          <X className="w-4 h-4 text-slate-400" />
        </button>
      </div>
    </div>
  );
};

export default AdminPwaBar;
