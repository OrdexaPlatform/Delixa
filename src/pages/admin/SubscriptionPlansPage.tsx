import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { safeFetchJson } from '../../utils/apiClient';
import {
  CheckCircle2,
  Clock,
  Crown,
  Loader2,
  Lock,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  XCircle,
  Gauge,
  Wallet,
} from 'lucide-react';

interface SubscriptionPlansPageProps {
  navigate: (path: string) => void;
  /** Set by the route guard when the server says the period has ended. */
  expired?: boolean;
}

interface PublicPlan {
  id: string;
  code: string;
  name: string;
  price: number;
  currency: string;
  billing_cycle: string;
  order_limit: number;
  courier_limit: number;
  merchant_limit: number;
  features: string[];
}

interface PaymentRequest {
  id: string;
  plan_code: string;
  plan_name: string;
  amount: number;
  currency: string;
  payment_method: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  rejection_reason?: string | null;
}

const cycleLabel = (cycle: string) =>
  cycle === 'annual' ? 'سنويًا' : cycle === 'monthly' ? 'شهريًا' : cycle;

const methodLabel = (method: string) =>
  method === 'vodafone_cash' ? 'فودافون كاش' : 'إنستاباي';

const money = (amount: number, currency = 'EGP') =>
  `${Number(amount || 0).toLocaleString('en-US')} ${currency === 'EGP' ? 'ج.م' : currency}`;

const arabicDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';

/**
 * Plan picker and manual payment request.
 *
 * Choosing a plan opens a form carrying the company's own account code (read
 * only), the plan, the amount, the payment method and the receiving number,
 * plus a mandatory transfer screenshot. The request is filed as "بانتظار الدفع"
 * and the dashboard stays locked until a super admin approves it — there is no
 * grace period (Rabeea, 2026-12-30).
 */
// Last-resort value for the platform's receiving number, used only when both
// the API and platform_settings are unreachable (kept in sync with settings).
const DEFAULT_RECEIVING_NUMBER = '01003909447';

export const SubscriptionPlansPage: React.FC<SubscriptionPlansPageProps> = ({ navigate, expired: expiredProp }) => {
  const { adminSession, refreshAdminCompany, logoutAdmin } = useAuth();
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [company, setCompany] = useState<{ id: string; name: string; account_code?: string } | null>(null);
  const [receivingNumber, setReceivingNumber] = useState<string | null>(null);
  const [copied, setCopied] = useState<'code' | 'number' | null>(null);

  const copyToClipboard = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value === accountCode ? 'code' : 'number');
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      /* clipboard blocked: the value stays visible to type by hand */
    }
  };
  const [latestRequest, setLatestRequest] = useState<PaymentRequest | null>(null);

  const [selected, setSelected] = useState<PublicPlan | null>(null);
  const [method, setMethod] = useState<'instapay' | 'vodafone_cash'>('instapay');
  const [imageName, setImageName] = useState<string | null>(null);
  const [imageData, setImageData] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [usage, setUsage] = useState<{
    used: number; limit: number | null; remaining: number | null;
    percent: number; blocked: boolean; cycle?: string;
  } | null>(null);
  const [walletInfo, setWalletInfo] = useState<any>(null);
  const [switchingPricing, setSwitchingPricing] = useState(false);
  const [topupAmount, setTopupAmount] = useState('500');
  const [topupMethod, setTopupMethod] = useState<'instapay' | 'vodafone_cash'>('instapay');
  const [topupImage, setTopupImage] = useState<string | null>(null);
  const [topupName, setTopupName] = useState<string | null>(null);
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupNote, setTopupNote] = useState<string | null>(null);

  const pickTopupImage = (file: File | null) => {
    setTopupNote(null);
    if (!file) {
      setTopupImage(null);
      setTopupName(null);
      return;
    }
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setTopupNote('صورة التحويل لازم تكون PNG أو JPG');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setTopupImage(String(reader.result || ''));
      setTopupName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const submitTopup = async () => {
    setTopupNote(null);
    const amount = Number(topupAmount);
    if (!Number.isFinite(amount) || amount < Number(walletInfo?.min_topup || 500)) {
      setTopupNote(`أقل مبلغ للشحن ${Number(walletInfo?.min_topup || 500).toLocaleString()} ج.م`);
      return;
    }
    if (!topupImage) {
      setTopupNote('ارفع صورة التحويل قبل الإرسال');
      return;
    }
    setTopupBusy(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) {
        setTopupNote('انتهت الجلسة — سجّل الدخول تاني');
        return;
      }
      const res = await safeFetchJson<any>('/api/company/wallet/topup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, payment_method: topupMethod, transfer_image: topupImage }),
      });
      if (res.ok && res.data?.success) {
        setTopupNote('تم إرسال طلب الشحن. الرصيد بيتضاف أول ما نأكد التحويل.');
        setTopupImage(null);
        setTopupName(null);
      } else {
        setTopupNote(res.data?.error || 'تعذر إرسال الطلب، جرب تاني');
      }
    } catch {
      setTopupNote('تعذر إرسال الطلب، جرب تاني');
    } finally {
      setTopupBusy(false);
    }
  };
  const [switchNote, setSwitchNote] = useState<string | null>(null);

  const switchPricing = async (mode: string) => {
    setError(null);
    setSwitchingPricing(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) {
        setError('انتهت الجلسة — سجّل الدخول تاني');
        return;
      }
      const res = await safeFetchJson<any>('/api/company/pricing/switch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      if (res.ok && res.data?.success) {
        setSwitchNote(res.data.message || 'تم تسجيل التحويل');
        setWalletInfo((prev: any) => (prev ? { ...prev, pending_mode: res.data.pending_mode, pending_from: res.data.effective_from } : prev));
      } else {
        setError(res.data?.error || 'تعذر التحويل، جرب تاني');
      }
    } catch {
      setError('تعذر التحويل، جرب تاني');
    } finally {
      setSwitchingPricing(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let token: string | undefined;
      try {
        const { data: sess } = await supabase.auth.getSession();
        token = sess?.session?.access_token;
      } catch {
        token = undefined;
      }
      if (!token) return;
      const { ok, data } = await safeFetchJson<any>('/api/company/plan-usage', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!cancelled && ok && data?.success && data.usage) setUsage(data.usage);

      const walletRes = await safeFetchJson<any>('/api/company/wallet', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!cancelled && walletRes.ok && walletRes.data?.success) setWalletInfo(walletRes.data);
    })();
    return () => { cancelled = true; };
  }, []);

  const sessionCompany = adminSession?.company;
  const accountCode = company?.account_code || sessionCompany?.account_code || '—';
  const expired = useMemo(() => {
    if (typeof expiredProp === 'boolean') return expiredProp;
    if (!sessionCompany?.subscription_end_date) return false;
    const end = new Date(sessionCompany.subscription_end_date);
    end.setHours(23, 59, 59, 999);
    return end.getTime() < Date.now();
  }, [expiredProp, sessionCompany?.subscription_end_date]);

  const loadPaymentInfo = useCallback(async () => {
    // The account code and the receiving number must never be blank on the
    // payment form, so this walks three sources before giving up.
    let token: string | undefined;
    try {
      const { data: sess } = await supabase.auth.getSession();
      token = sess?.session?.access_token;
    } catch {
      token = undefined;
    }
    if (!token) token = (adminSession as any)?.session?.access_token;

    if (token) {
      const { ok, data } = await safeFetchJson<any>('/api/company/payment-info', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (ok && data?.success) {
        setCompany(data.company || null);
        setReceivingNumber(data.receiving_number || null);
        setLatestRequest(data.latest_request || null);
      }
    }

    // Fallback 1: read the company row and the platform settings directly.
    try {
      const companyId = adminSession?.company?.id;
      if (companyId) {
        const { data: row } = await supabase
          .from('companies')
          .select('id, name, account_code')
          .eq('id', companyId)
          .maybeSingle();
        if (row) setCompany((prev) => prev || (row as any));
      }
    } catch { /* keep the session copy */ }

    try {
      const { data: settings } = await supabase
        .from('platform_settings')
        .select('value')
        .eq('key', 'general')
        .maybeSingle();
      const number = (settings as any)?.value?.payment_receiving_number;
      if (number) setReceivingNumber((prev) => prev || number);
    } catch { /* the API value, if any, stands */ }
  }, [adminSession]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data, error: plansError } = await supabase
          .from('platform_subscription_plans')
          .select('id, code, name, price, currency, billing_cycle, order_limit, courier_limit, merchant_limit, features')
          .eq('is_public', true)
          .eq('is_active', true)
          .in('code', ['package_5000', 'package_15000', 'package_40000'])
          .order('price', { ascending: true });
        if (!mounted) return;
        if (plansError) setError('تعذر تحميل الباقات، اسحب لتحديث الصفحة');
        setPlans((data || []) as PublicPlan[]);
      } catch (e) {
        if (mounted) setError('تعذر تحميل الباقات، اسحب لتحديث الصفحة');
      } finally {
        if (mounted) setLoading(false);
      }
      try { await loadPaymentInfo(); } catch { /* payment info is optional */ }
    })();
    return () => { mounted = false; };
  }, [loadPaymentInfo]);

  const pickFile = (file: File | null) => {
    setError(null);
    if (!file) {
      setImageName(null);
      setImageData(null);
      return;
    }
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setError('صورة التحويل لازم تكون PNG أو JPG');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('حجم الصورة أكبر من ٦ ميجابايت');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageData(String(reader.result || ''));
      setImageName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const submitRequest = async () => {
    if (!selected) return;
    if (!imageData) {
      setError('ارفع صورة التحويل قبل إرسال الطلب');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) {
        setError('انتهت الجلسة، يرجى تسجيل الدخول من جديد.');
        return;
      }
      const { ok, data } = await safeFetchJson<any>('/api/company/payment-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ plan_code: selected.code, payment_method: method, transfer_image: imageData }),
      });
      if (!ok || !data?.success) {
        setError(data?.error || 'تعذر إرسال الطلب، جرب تاني.');
        if (data?.request) setLatestRequest(data.request);
        return;
      }
      setLatestRequest(data.request);
      setSelected(null);
      setImageData(null);
      setImageName(null);
      if (refreshAdminCompany) await refreshAdminCompany();
    } catch (err: any) {
      setError(err?.message || 'حدث خطأ غير متوقع');
    } finally {
      setSubmitting(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8" dir="rtl">
      <div className="max-w-5xl mx-auto space-y-6">{children}</div>
    </div>
  );

  // ---------------------------------------------------------------- pending --
  if (latestRequest && latestRequest.status === 'pending') {
    return shell(
      <>
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
            <Clock className="w-3.5 h-3.5" /> طلبك قيد المراجعة
          </div>
          <h1 className="text-2xl font-black text-slate-900">استلمنا طلب الدفع، ومستنيين تأكيد التحويل</h1>
          <p className="text-sm text-slate-500">
            التفعيل خلال يوم عمل واحد من تأكيد التحويل، والمميزات هتتفتح تلقائيًا أول ما نتأكد. مفيش دخول للوحة قبل كده.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">كود الحساب</span>
            <span className="font-mono font-bold text-slate-900" dir="ltr">{accountCode}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">الباقة</span>
            <span className="font-bold text-slate-900">{latestRequest.plan_name}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">المبلغ</span>
            <span className="font-bold text-slate-900">{money(latestRequest.amount, latestRequest.currency)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">طريقة الدفع</span>
            <span className="font-bold text-slate-900">{methodLabel(latestRequest.payment_method)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">تاريخ الطلب</span>
            <span className="text-slate-700">{arabicDate(latestRequest.created_at)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">الحالة</span>
            <span className="inline-flex items-center gap-1 text-amber-600 font-bold">
              <Clock className="w-3.5 h-3.5" /> بانتظار الدفع
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            onClick={async () => { await loadPaymentInfo(); if (refreshAdminCompany) await refreshAdminCompany(); }}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" /> تحديث الحالة
          </button>
          <button
            onClick={() => setLatestRequest({ ...latestRequest, status: 'rejected' })}
            className="flex-1 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-bold"
          >
            إرسال طلب تاني
          </button>
        </div>

        <div className="text-center">
          <button onClick={async () => { await logoutAdmin(); navigate('/login/admin'); }} className="text-xs text-slate-400 hover:text-slate-600">
            تسجيل الخروج
          </button>
        </div>
      </>
    );
  }

  // ------------------------------------------------------------------- form --
  if (selected) {
    return shell(
      <>
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> طلب دفع اشتراك
          </div>
          <h1 className="text-2xl font-black text-slate-900">أكمل بيانات التحويل</h1>
          <p className="text-sm text-slate-500">حوّل المبلغ على الرقم الظاهر، وارفع صورة التحويل. التفعيل خلال يوم عمل واحد من تأكيد التحويل.</p>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl p-3 text-center">{error}</div>
        )}

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="rounded-xl border-2 border-slate-900/10 bg-slate-50 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-500 mb-1">كود حسابك</div>
                <div className="font-mono font-black text-2xl text-slate-900 tracking-wider" dir="ltr">
                  {accountCode}
                </div>
              </div>
              {accountCode !== '—' && (
                <button
                  type="button"
                  onClick={() => copyToClipboard(accountCode)}
                  className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-slate-400"
                >
                  {copied === 'code' ? 'تم النسخ' : 'نسخ'}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1">
              <Lock className="w-3 h-3" /> اكتب الكود في خانة الغرض أو الملاحظات وقت التحويل.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
            <div>
              <div className="text-xs text-slate-500">الباقة</div>
              <div className="font-bold text-slate-900">{selected.name}</div>
            </div>
            <div className="text-left">
              <div className="text-xs text-slate-500">المبلغ</div>
              <div className="font-black text-slate-900">{money(selected.price, selected.currency)}</div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-2">طريقة الدفع</label>
            <div className="grid grid-cols-2 gap-2">
              {(['instapay', 'vodafone_cash'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`py-2.5 rounded-xl border text-sm font-bold transition ${
                    method === m
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300'
                  }`}
                >
                  {methodLabel(m)}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs text-emerald-700 font-bold mb-1">رقم الاستلام ({methodLabel(method)})</div>
                <div className="font-mono font-black text-xl text-emerald-800" dir="ltr">
                  {receivingNumber || DEFAULT_RECEIVING_NUMBER}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard(receivingNumber || DEFAULT_RECEIVING_NUMBER)}
                className="shrink-0 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 hover:border-emerald-500"
              >
                {copied === 'number' ? 'تم النسخ' : 'نسخ'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">صورة التحويل (إلزامية)</label>
            <label className="flex items-center justify-center gap-2 w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-6 cursor-pointer hover:border-blue-400">
              <Upload className="w-4 h-4 text-slate-500" />
              <span className="text-sm text-slate-600">{imageName || 'ارفع صورة التحويل (PNG أو JPG)'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0] || null)}
              />
            </label>
            {imageData && (
              <img src={imageData} alt="صورة التحويل" className="mt-3 max-h-48 rounded-xl border border-slate-200 mx-auto" />
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={submitRequest}
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              إرسال طلب الدفع
            </button>
            <button
              onClick={() => { setSelected(null); setError(null); }}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-bold"
            >
              رجوع
            </button>
          </div>
        </div>
      </>
    );
  }

  // ------------------------------------------------------------------ plans --
  return shell(
    <>
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5" /> اشتراك منصة DELIXA
        </div>
        <h1 className="text-2xl font-black text-slate-900">اختار طريقة الدفع</h1>
        <p className="text-sm text-slate-500">
          ١٥ يوم مجانية من تاريخ إنشاء الحساب بدون أي حدود. بعدها تختار: محفظة بجنيه للشحنة، أو باقة شهرية بحد شحنات.
        </p>
        <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs">
          <span className="text-slate-500">كود حسابك</span>
          <span className="font-mono font-bold text-slate-900" dir="ltr">{accountCode}</span>
        </div>
      </div>

      {walletInfo?.wallet && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3" id="wallet-panel">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-600" />
              محفظتك
            </span>
            <span className="text-lg font-black font-mono text-slate-900">
              {Number(walletInfo.wallet.balance || 0).toLocaleString()} <span className="text-xs font-normal">ج.م</span>
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2">
              <div className="text-emerald-700 font-bold">الفترة المجانية</div>
              <div className="text-emerald-900 font-mono">
                {walletInfo.wallet.inFreePeriod
                  ? `فاضل ${walletInfo.wallet.daysLeftInFreePeriod} يوم`
                  : 'خلصت'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              <div className="text-slate-600 font-bold">نظامك</div>
              <div className="text-slate-900">
                {walletInfo.wallet.mode === 'wallet'
                  ? 'محفظة — جنيه للشحنة'
                  : `باقة ${Number(walletInfo.wallet.cap || 0).toLocaleString()} شحنة`}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              <div className="text-slate-600 font-bold">شحنات الشهر</div>
              <div className="text-slate-900 font-mono">
                {walletInfo.wallet.shipmentsThisCycle}
                {walletInfo.wallet.cap ? ` / ${Number(walletInfo.wallet.cap).toLocaleString()}` : ''}
              </div>
            </div>
          </div>
          {Array.isArray(walletInfo.ledger) && walletInfo.ledger.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-200">
                    <th className="py-1.5 text-start font-bold">الحركة</th>
                    <th className="py-1.5 text-start font-bold">المبلغ</th>
                    <th className="py-1.5 text-start font-bold">الرصيد قبل → بعد</th>
                    <th className="py-1.5 text-start font-bold">التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  {walletInfo.ledger.slice(0, 8).map((row: any) => (
                    <tr key={row.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-1.5 text-slate-800">
                        {row.type === 'topup' ? 'شحن رصيد' : row.type === 'shipment_fee' ? `خصم شحنة ${row.order_number || ''}` : (row.description || 'تسوية')}
                      </td>
                      <td className={`py-1.5 font-mono font-bold ${Number(row.amount) < 0 ? 'text-rose-700' : 'text-emerald-700'}`} dir="ltr">
                        {Number(row.amount).toLocaleString()}
                      </td>
                      <td className="py-1.5 font-mono text-slate-600" dir="ltr">
                        {Number(row.balance_before).toLocaleString()} → {Number(row.balance_after).toLocaleString()}
                      </td>
                      <td className="py-1.5 text-slate-500">{new Date(row.created_at).toLocaleDateString('ar-EG')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="text-[11px] font-bold text-slate-700">اشحن رصيد</div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={Number(walletInfo.min_topup || 500)}
                step="50"
                value={topupAmount}
                onChange={(e) => setTopupAmount(e.target.value)}
                className="w-28 px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                aria-label="مبلغ الشحن"
              />
              <select
                value={topupMethod}
                onChange={(e) => setTopupMethod(e.target.value as any)}
                className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                aria-label="طريقة الدفع"
              >
                <option value="instapay">إنستاباي</option>
                <option value="vodafone_cash">فودافون كاش</option>
              </select>
              <label className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-50">
                {topupName ? 'تم اختيار الصورة' : 'صورة التحويل'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) pickTopupImage(file);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                onClick={submitTopup}
                disabled={topupBusy}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {topupBusy ? 'جاري الإرسال...' : 'إرسال طلب الشحن'}
              </button>
            </div>
            {topupNote && <div className="text-[11px] text-slate-700">{topupNote}</div>}
            {receivingNumber && (
              <div className="text-[10.5px] text-slate-500">
                حوّل على رقم الاستلام: <span className="font-mono font-bold text-slate-800" dir="ltr">{receivingNumber}</span>
              </div>
            )}
          </div>

          {switchNote && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-[11px] px-3 py-2">{switchNote}</div>
          )}
          <p className="text-[10.5px] text-slate-400">
            أقل مبلغ شحن {Number(walletInfo.min_topup || 500).toLocaleString()} ج.م. الشحن بيتخصم وقت إنشاء الشحنة، والقراءة والتقارير والتصدير شغالين حتى لو الرصيد صفر.
          </p>
        </div>
      )}

      {usage && (
        <div className={`rounded-xl border p-4 ${usage.blocked ? 'bg-rose-50 border-rose-200' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Gauge className="w-4 h-4 text-blue-600" />
              الشحنات في باقتك
            </span>
            <span className="text-xs font-mono font-bold text-slate-900">
              {usage.limit === null ? `${usage.used} شحنة — بلا حد` : `${usage.used} / ${usage.limit}`}
            </span>
          </div>
          {usage.limit !== null && (
            <>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${usage.blocked ? 'bg-rose-500' : usage.percent >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                  style={{ width: `${usage.percent}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                {usage.blocked
                  ? 'وصلت لحد الشحنات في الباقة — إنشاء الشحنات مقفول لحد ما ترقّي الباقة.'
                  : `فاضل لك ${usage.remaining} شحنة في الدورة الحالية.`}
              </p>
            </>
          )}
        </div>
      )}

      {latestRequest?.status === 'rejected' && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl p-3 text-center flex items-center justify-center gap-2">
          <XCircle className="w-4 h-4" />
          الطلب السابق اترفض{latestRequest.rejection_reason ? `: ${latestRequest.rejection_reason}` : ''} — تقدر تبعت طلب جديد.
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl p-3 text-center">{error}</div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500 gap-2 text-sm">
          <Loader2 className="w-5 h-5 animate-spin" /> جاري تحميل الباقات...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className={`relative bg-white border rounded-2xl p-6 flex flex-col ${walletInfo?.wallet?.mode === 'wallet' ? 'border-emerald-300 ring-1 ring-emerald-200 shadow-sm' : 'border-slate-200 shadow-sm'}`}>
            {walletInfo?.wallet?.mode === 'wallet' && (
              <div className="absolute -top-3 right-4 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-black">
                نظامك الحالي
              </div>
            )}
            <h2 className="text-lg font-black text-slate-900">المحفظة</h2>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-black text-slate-900">١</span>
              <span className="text-xs text-slate-500 font-bold">ج.م / شحنة</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">من غير أي حد للشحنات ولا للمناديب ولا للمتاجر</p>
            <ul className="mt-4 space-y-2 text-xs text-slate-700 flex-1">
              {['جنيه على كل شحنة، يتخصم وقت الإنشاء', 'أقل مبلغ شحن ٥٠٠ ج.م', 'سجل حركات كامل لكل جنيه', 'القراءة والتقارير شغالة حتى لو الرصيد صفر'].map((f, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => switchPricing('wallet')}
              disabled={switchingPricing || walletInfo?.wallet?.mode === 'wallet'}
              className="mt-5 w-full py-2.5 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
            >
              <Wallet className="w-4 h-4" />
              {walletInfo?.wallet?.mode === 'wallet' ? 'أنت على المحفظة' : switchingPricing ? 'جاري التحويل...' : 'خلّيني على المحفظة'}
            </button>
          </div>
          {plans.map((plan) => {
            const isBest = plan.code === 'package_15000';
            return (
              <div key={plan.id} className={`relative bg-white border rounded-2xl p-6 flex flex-col ${isBest ? 'border-amber-300 ring-1 ring-amber-200 shadow-lg shadow-amber-100' : 'border-slate-200 shadow-sm'}`}>
                {isBest && (
                  <div className="absolute -top-3 right-4 px-3 py-1 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black flex items-center gap-1">
                    <Crown className="w-3 h-3" /> الأكثر مبيعًا
                  </div>
                )}
                <h2 className="text-lg font-black text-slate-900">{plan.name}</h2>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900">{Number(plan.price).toLocaleString('en-US')}</span>
                  <span className="text-xs text-slate-500 font-bold">ج.م / {cycleLabel(plan.billing_cycle)}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">الأسعار لا تشمل ضريبة القيمة المضافة (14%)</p>
                <ul className="mt-4 space-y-2 text-xs text-slate-700 flex-1">
                  {(plan.features || [])
                    .filter((f) => !/ضريبة القيمة المضافة/.test(String(f)))
                    .map((f, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                </ul>
                <button
                  onClick={() => { setSelected(plan); setError(null); }}
                  className={`mt-5 w-full py-2.5 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 ${isBest ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  اختيار الباقة
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="text-center text-xs text-slate-500 flex items-center justify-center gap-2">
        <MessageCircle className="w-3.5 h-3.5" />
        الدفع يدوي: إنستاباي أو فودافون كاش — وتقدر تتواصل مع الدعم لو محتاج مساعدة.
      </div>

      <div className="text-center">
        <button onClick={async () => { await logoutAdmin(); navigate('/login/admin'); }} className="text-xs text-slate-400 hover:text-slate-600">
          تسجيل الخروج
        </button>
      </div>
    </>
  );
};

export default SubscriptionPlansPage;
