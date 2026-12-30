import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { safeFetchJson } from '../../utils/apiClient';
import { CheckCircle2, Crown, Loader2, MessageCircle, ShieldCheck, Sparkles } from 'lucide-react';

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

const cycleLabel = (cycle: string) =>
  cycle === 'annual' ? 'سنويًا' : cycle === 'monthly' ? 'شهريًا' : cycle;

/**
 * Plan picker shown to a company owner whose free trial (or paid period) has
 * ended, and reachable from settings at any time. Choosing a plan records the
 * subscription as "بانتظار الدفع" and keeps the platform usable for one month
 * while the manual payment is confirmed by DELIXA.
 *
 * The dashboard is light, so this page is light too: the global theme in
 * index.css forces every .bg-slate-900/.text-white container to white and
 * slate, which made a dark card render white text on white.
 */
export const SubscriptionPlansPage: React.FC<SubscriptionPlansPageProps> = ({ navigate, expired: expiredProp }) => {
  const { adminSession, refreshAdminCompany, logoutAdmin } = useAuth();
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ planName: string; endDate: string; instructions?: any } | null>(null);

  const company = adminSession?.company;
  const expired = useMemo(() => {
    if (typeof expiredProp === 'boolean') return expiredProp;
    if (!company?.subscription_end_date) return false;
    const end = new Date(company.subscription_end_date);
    end.setHours(23, 59, 59, 999);
    return end.getTime() < Date.now();
  }, [expiredProp, company?.subscription_end_date]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data } = await supabase
        .from('platform_subscription_plans')
        .select('id, code, name, price, currency, billing_cycle, order_limit, courier_limit, merchant_limit, features')
        .eq('is_public', true)
        .eq('is_active', true)
        .order('price', { ascending: true });
      if (!mounted) return;
      setPlans((data || []) as PublicPlan[]);
      setLoading(false);
    })();
    return () => { mounted = false; };
  }, []);

  const choosePlan = async (plan: PublicPlan) => {
    setSubmitting(plan.code);
    setError(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) {
        setError('انتهت الجلسة، يرجى تسجيل الدخول من جديد.');
        return;
      }
      const { ok, data } = await safeFetchJson<any>('/api/company/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ plan_code: plan.code }),
      });
      if (!ok || !data?.success) {
        setError(data?.error || 'تعذر تسجيل الاشتراك، يرجى المحاولة مرة أخرى.');
        return;
      }
      setDone({ planName: data.plan_name || plan.name, endDate: data.grace_end_date || '', instructions: data.instructions });
      if (refreshAdminCompany) await refreshAdminCompany();
    } catch (err: any) {
      setError(err?.message || 'حدث خطأ غير متوقع');
    } finally {
      setSubmitting(null);
    }
  };

  if (done) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4" dir="rtl">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xl space-y-5 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-black text-slate-900">تم تسجيل اشتراكك: {done.planName}</h1>
          <p className="text-sm text-slate-600">
            الاشتراك مسجّل بحالة <span className="font-bold text-amber-600">بانتظار الدفع</span>. المنصة شغالة معاك
            {done.endDate ? <> والفترة المتاحة لحد تأكيد الدفع تنتهي في <span className="font-bold text-slate-900">{new Date(done.endDate).toLocaleDateString('ar-EG')}</span>.</> : ' ولحد تأكيد الدفع.'}
          </p>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-right text-xs text-slate-600 space-y-2">
            <div className="font-bold text-slate-900">إتمام الدفع</div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">واتساب / هاتف الدعم:</span>
              <a href={`https://wa.me/${String(done.instructions?.whatsapp || '').replace(/[^0-9]/g, '')}`} className="text-emerald-600 font-mono" dir="ltr">
                {done.instructions?.whatsapp || '—'}
              </a>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">إنستاباي:</span>
              <span className="text-slate-800 font-mono" dir="ltr">{done.instructions?.instapay || 'يُرسل عند التواصل'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">البريد:</span>
              <span className="text-slate-800 font-mono" dir="ltr">{done.instructions?.email || '—'}</span>
            </div>
          </div>
          <button onClick={() => navigate('/dashboard')} className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold">
            الدخول إلى لوحة التحكم
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8" dir="rtl">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" /> اشتراك منصة DELIXA
          </div>
          <h1 className="text-2xl font-black text-slate-900">
            {expired ? 'انتهت فترتك المجانية — اختر الباقة المناسبة' : 'اختر باقة الاشتراك'}
          </h1>
          <p className="text-sm text-slate-500">
            {expired
              ? 'اختار الباقة وهنسجّل اشتراكك فورًا. المنصة هتفضل شغالة معاك لحد تأكيد الدفع (بحد أقصى شهر).'
              : 'تقدر تغيّر باقتك في أي وقت. الاشتراك بيتسجل فورًا وبانتظار تأكيد الدفع.'}
          </p>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl p-3 text-center">{error}</div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500 gap-2 text-sm">
            <Loader2 className="w-5 h-5 animate-spin" /> جاري تحميل الباقات...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {plans.map((plan) => {
              const isBest = plan.code === 'annual_8990' || plan.billing_cycle === 'annual';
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
                    onClick={() => choosePlan(plan)}
                    disabled={submitting !== null}
                    className={`mt-5 w-full py-2.5 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 ${isBest ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-blue-600 hover:bg-blue-500 text-white'} disabled:opacity-60`}
                  >
                    {submitting === plan.code ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    اختيار الباقة
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <MessageCircle className="w-3.5 h-3.5" />
          الدفع حاليًا يدوي: إنستاباي أو واتساب — وتقدر تتواصل مع الدعم لو محتاج مساعدة.
        </div>

        <div className="text-center">
          <button
            onClick={async () => { await logoutAdmin(); navigate('/login/admin'); }}
            className="text-xs text-slate-400 hover:text-slate-600"
          >
            تسجيل الخروج
          </button>
        </div>
      </div>
    </div>
  );
};

export default SubscriptionPlansPage;
