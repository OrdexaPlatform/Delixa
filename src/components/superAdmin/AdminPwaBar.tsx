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
    try {
      if (typeof Notification === 'undefined') {
        setMessage('المتصفح ده مش بيدعم الإشعارات.');
        return;
      }
      if (isIOS && !standalone) {
        setMessage('الإشعارات على الآيفون بتشتغل بعد تثبيت التطبيق: اضغط مشاركة ← «إضافة إلى الشاشة الرئيسية»، وبعدها افتح التطبيق من الأيقونة وفعّل الإشعارات من هنا.');
        return;
      }
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') {
        setMessage(
          result === 'denied'
            ? 'الإشعارات مرفوضة. افتح إعدادات الموقع في المتصفح وفعّل الإشعارات، وبعدها اضغط تاني.'
            : 'المتصفح ما أكدش إذن الإشعارات. اضغط «السماح» في الرسالة اللي بتظهر، أو فعّلها من إعدادات الموقع.'
        );
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const keyRes = await safeFetchJson<any>('/api/super-admin/push/public-key', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const publicKey = keyRes.ok ? keyRes.data?.public_key : null;
      if (!publicKey) {
        setMessage(keyRes.data?.error || 'الإشعارات غير مهيأة على السيرفر.');
        return;
      }
      const existing = await reg.pushManager.getSubscription();
      const subscription =
        existing ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));
      const saved = await safeFetchJson<any>('/api/super-admin/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      setMessage(
        saved.ok && saved.data?.success
          ? 'تم تفعيل الإشعارات على الجهاز ده — هيوصلك إشعار أول ما يوصل طلب دفع جديد.'
          : saved.data?.error || 'تعذر حفظ الاشتراك، جرب تاني.'
      );
    } catch (err: any) {
      setMessage(err?.message || 'تعذر تفعيل الإشعارات.');
    } finally {
      setBusy(false);
    }
  };

  if (dismissed) return null;

  const notificationsOn = permission === 'granted' && standalone;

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
        <button
          onClick={enableNotifications}
          disabled={busy || permission === 'granted'}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold ${
            notificationsOn
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          } disabled:opacity-70`}
        >
          {notificationsOn ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
          {notificationsOn ? 'الإشعارات مفعّلة' : 'تفعيل الإشعارات'}
        </button>
        <button onClick={() => setDismissed(true)} className="p-1.5 rounded-lg hover:bg-slate-100" aria-label="إغلاق">
          <X className="w-4 h-4 text-slate-400" />
        </button>
      </div>
    </div>
  );
};

export default AdminPwaBar;
