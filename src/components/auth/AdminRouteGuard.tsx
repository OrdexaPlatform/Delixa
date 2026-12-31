import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { AlertTriangle, Phone, Mail, LogOut, ShieldAlert, Clock } from 'lucide-react';
import { safeFetchJson } from '../../utils/apiClient';
import { supabase } from '../../lib/supabase';
import { isCompanySubscriptionActive } from '../../lib/db';
import { ReadOnlyLock } from '../subscription/ReadOnlyLock';
import { subscriptionWarning } from '../../lib/subscriptionWarning.mjs';

interface AdminRouteGuardProps {
  children: React.ReactNode;
  navigate: (path: string) => void;
}

export const AdminRouteGuard: React.FC<AdminRouteGuardProps> = ({ children, navigate }) => {
  const { adminSession, session, loading, logoutAdmin } = useAuth();
  const activeAdmin = adminSession || (session?.profile.role === 'admin' ? session : null);
  const [isSuspended, setIsSuspended] = useState<boolean>(() => {
    const status = activeAdmin?.company?.status;
    return status === 'suspended' || status === 'disabled';
  });
  // The session's company row is a snapshot from login, so the expiry is
  // re-checked against the server below; this is only the first guess.
  const companyRow = activeAdmin?.company || (session as any)?.company || null;
  const [subscriptionExpired, setSubscriptionExpired] = useState<boolean>(() =>
    isCompanySubscriptionActive(companyRow).isExpired
  );
  // A filed payment request turns the lock into read-only access instead of a
  // full stop (Rabeea, 2026-12-30): the company can read and export its data.
  const [paymentPending, setPaymentPending] = useState<boolean | null>(null);
  // A week before the subscription ends, and again on the last day.
  const [expiryWarning, setExpiryWarning] = useState<any>(() => subscriptionWarning(companyRow || {}));

  // Verify real-time status from backend if session exists
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // A session restored from localStorage carries no token, so fall back to
      // the live Supabase session before giving up on the server check.
      let token = activeAdmin?.session?.access_token;
      if (!token) {
        const { data } = await supabase.auth.getSession();
        token = data?.session?.access_token;
      }
      if (!token || cancelled) return;
      safeFetchJson<any>('/api/company/verify-status', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
        .then(({ ok, data }) => {
          if (cancelled) return;
          if (ok && data?.success) {
            if (data?.isSuspended !== undefined) setIsSuspended(Boolean(data.isSuspended));
            const serverCompany = data?.company;
            if (serverCompany) {
              const status = serverCompany.status;
              if (status === 'suspended' || status === 'disabled') {
                setIsSuspended(true);
              }
              const end = serverCompany.subscription_end_date ? new Date(serverCompany.subscription_end_date) : null;
              if (end) end.setHours(23, 59, 59, 999);
              setSubscriptionExpired(status === 'expired' || Boolean(end && end.getTime() < Date.now()));
              if (data?.warning) setExpiryWarning(data.warning);
            }
          }
        })
        .catch(() => {});

      const info = await safeFetchJson<any>('/api/company/payment-info', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (cancelled) return;
      if (info.ok && info.data?.success) {
        setPaymentPending(info.data?.latest_request?.status === 'pending');
      }
    })();
    return () => { cancelled = true; };
  }, [activeAdmin]);

  useEffect(() => {
    if (!loading && !activeAdmin) {
      navigate('/login/admin');
    }
  }, [activeAdmin, loading, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-xl animate-spin" />
          <p className="text-xs font-semibold text-slate-600">جاري التحقق من صلاحيات الإدارة...</p>
        </div>
      </div>
    );
  }

  if (!activeAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-xl animate-spin" />
          <p className="text-xs font-semibold text-slate-600">يرجى تسجيل الدخول كمدير شركة...</p>
        </div>
      </div>
    );
  }

  // Company is Suspended by Super Admin
  if (isSuspended || activeAdmin.company?.status === 'suspended' || activeAdmin.company?.status === 'disabled') {
    return (
      <div id="company-suspended-lockout" className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4" dir="rtl">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center shadow-2xl space-y-5">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mb-2">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <div>
            <h1 className="text-xl font-black text-white">حساب الشركة موقوف</h1>
            <p className="text-sm font-semibold text-amber-400 mt-2">
              حساب شركتك موقوف حاليًا. يرجى التواصل مع إدارة DELIXA.
            </p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              تم تعليق استخدام المنصة للشركة مؤقتاً بواسطة إدارة المنصة المركزية. جميع بياناتك وشحناتك وسجلاتك محفوظة بأمان.
            </p>
          </div>

          <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-4 space-y-2.5 text-xs text-slate-300">
            <div className="font-bold text-white text-right">لإعادة التفعيل، يرجى التواصل مع الدعم:</div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">البريد الإلكتروني:</span>
              <a href="mailto:support@delixa.app" className="text-blue-400 hover:underline font-mono">support@delixa.app</a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">الهاتف / واتساب:</span>
              <span className="text-slate-200 font-mono" dir="ltr">+20 100 000 0000</span>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={async () => {
                await logoutAdmin();
                navigate('/login/admin');
              }}
              className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // The paid period ended (Rabeea, 2026-12-30): the company keeps its data and
  // its exports, every write is refused by the API and by the database, and a
  // banner explains the state with a renewal button. Nobody is locked out of
  // reading their own records.
  const onRenewalPage =
    typeof window !== 'undefined' &&
    (window.location.pathname === '/subscription' || window.location.pathname === '/admin/subscription');

  if (subscriptionExpired && !onRenewalPage) {
    const renewalPending = paymentPending === true;
    return (
      <>
        <ReadOnlyLock />
        <div
          id="read-only-subscription-banner"
          dir="rtl"
          className="sticky top-0 z-[60] bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 text-xs text-amber-900">
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              {renewalPending
                ? 'طلب الدفع بتاعك قيد المراجعة — الحساب للعرض والتصدير بس، وعمليات التشغيل مقفولة لحد التفعيل.'
                : 'اشتراكك انتهى — بياناتك كلها موجودة وتقدر تشوفها وتصدّرها، بس عمليات التشغيل مقفولة. جدّد الاشتراك عشان ترجع تكمل شغل.'}
            </span>
          </div>
          <button
            onClick={() => navigate('/subscription')}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0"
          >
            {renewalPending ? 'متابعة طلب الدفع' : 'تجديد الاشتراك'}
          </button>
        </div>
        {children}
      </>
    );
  }

  const showExpiryBanner =
    !subscriptionExpired && (expiryWarning?.level === 'week' || expiryWarning?.level === 'last_day');
  const expiryIsToday = expiryWarning?.level === 'last_day';

  return (
    <>
      {showExpiryBanner && (
        <div
          id="subscription-expiry-banner"
          dir="rtl"
          className={`sticky top-0 z-[60] border-b px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            expiryIsToday ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div className={`flex items-center gap-2 text-xs ${expiryIsToday ? 'text-rose-900' : 'text-amber-900'}`}>
            <Clock className="w-4 h-4 shrink-0" />
            <span>{expiryWarning.messageAr}</span>
          </div>
          <button
            onClick={() => navigate('/subscription')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 ${
              expiryIsToday ? 'bg-rose-500 hover:bg-rose-400 text-white' : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            تجديد الاشتراك
          </button>
        </div>
      )}
      {children}
    </>
  );
};

