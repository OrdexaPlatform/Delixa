import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { supabase } from '../../lib/supabase';
import { DELIXA_LOGO_URL, DelixaLogo } from '../../components/common/DelixaLogo';
import {
  Check,
  Zap,
  ShieldCheck,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  HelpCircle,
  Phone,
  MessageCircle,
  Building2,
  Lock,
  Layers,
  BarChart3,
  Truck,
  Store,
  ChevronDown,
  Globe,
  Star,
  CheckCircle2,
  Clock
} from 'lucide-react';

interface PricingPageProps {
  navigate: (path: string) => void;
}

interface PricingPlan {
  id: string;
  code: string;
  name: string;
  price: number;
  currency: string;
  billing_cycle: string;
  features: string[] | null;
  is_active: boolean;
  is_public?: boolean;
}

export const PricingPage: React.FC<PricingPageProps> = ({ navigate }) => {
  const { isRTL, language, setLanguage } = useLanguage();
  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Plans come from the same table the super admin edits
  // (platform_subscription_plans), so a price/feature change shows up here
  // immediately without touching code.
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const trialDays = 30;

  const PLAN_ORDER = ['starter', 'growth', 'enterprise', 'semi_annual', 'annual'];

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase
          .from('platform_subscription_plans')
          .select('id,code,name,price,currency,billing_cycle,features,is_active,is_public')
          .eq('is_active', true)
          .eq('is_public', true);
        if (!cancelled && data && data.length > 0) {
          const sorted = [...(data as PricingPlan[])].sort(
            (a, b) => PLAN_ORDER.indexOf(a.code) - PLAN_ORDER.indexOf(b.code)
          );
          setPlans(sorted);
        }
      } catch (e) {
        console.warn('Pricing plans fetch failed:', e);
      } finally {
        if (!cancelled) setPlansLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const formatPrice = (v: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(v) || 0);
  const cycleLabel = (c: string) => {
    if (c === 'monthly') return 'شهر';
    if (c === 'yearly' || c === 'annual') return 'سنة';
    if (c === 'semi_annual') return '6 شهور';
    if (c === 'trial') return 'فترة تجريبية';
    return c || 'شهر';
  };

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  const sharedFeatures = [
    'إدارة غير محدودة للشحنات والطلبات بدون سقف يومي أو شهري',
    'نظام إدارة وتوزيع المناديب مع تحديد المناطق الجغرافية',
    'تطبيق ويب مخصص للمناديب للهواتف الذكية (تسليم، تحصيل، مرتجع)',
    'إدارة كاملة لحسابات المتاجر والتجار ونسب العمولات والشحن',
    'تسويات مالية وتحصيلات نقدية (COD) دقيقة وفورية',
    'نظام متكامل للمرتجعات والتسليم الجزئي وأسباب تعذر التوصيل',
    'رابط تتبع حي للعميل النهائي برقم الشحنة وتأكيد مواعيد الاستلام',
    'بيئة عمل سحابية معزولة تماماً لكل شركة (Multi-Tenant Isolation)',
    'تقارير إحصائية ولوجستية ورسوم بيانية لأداء الأسطول والأرباح',
    'سجل تدقيق كامل (Audit Log) لتتبع جميع العمليات والتعديلات',
    'دعم فني وتحديثات مستمرة للبنية التحتية للنظام',
  ];

  const faqs = [
    {
      q: 'هل توجد فترة تجربة مجانية للمنصة؟',
      a: 'نعم! بمجرد تسجيل حساب جديد لشركتك، ستحصل تلقائياً وفوراً على فترة تجريبية مجانية كاملة لمدة 30 يوم تشمل كافة مميزات المنصة بدون دفع مسبق وبدون طلب بطاقة بنكية.'
    },
    {
      q: 'ماذا يحدث عند انتهاء الفترة التجريبية أو الاشتراك؟',
      a: 'لن يتم حذف أي بيانات أو شحنات خاصة بشركتك مطلقاً. يتحول الحساب تلقائياً إلى (وضع القراءة فقط) للاطلاع على كافة السجلات والتقارير والشحنات القديمة، وعند التجديد يتم تفعيل إمكانية إنشاء الشحنات الجديدة فوراً.'
    },
    {
      q: 'هل تختلف الميزات والوظائف بين باقة الـ 6 شهور وباقة السنة؟',
      a: 'لا! في DELIXA نؤمن بأن كل شركة شحن تستحق أفضل الأدوات. كلتا الباقتين تتضمنان 100% من جميع وظائف وميزات المنصة بدون أي قيود أو حدود للشحنات، والفرق الوحيد هو مدة الاشتراك ونسبة التوفير الأكبر في باقة السنة.'
    },
    {
      q: 'كيف يتم عزل بيانات شركتي عن الشركات الأخرى؟',
      a: 'تعتمد DELIXA على معمارية Multi-Tenancy معزولة برمجياً وقواعدياً؛ بيانات الشحنات، المناديب، المتاجر، والتسويات المالية لشركتك مشفرة ومحمية بالكامل ولا يمكن لأي شركة أخرى الاطلاع عليها.'
    },
    {
      q: 'ما هي طرق السداد المتاحة عند التجديد أو الاشتراك؟',
      a: 'نوفر الدفع عبر التحويل البنكي، أو إنستاباي (InstaPay)، أو فودافون كاش، ومحافظ الهاتف المحمول، مع إصدار إيصال سداد رسمي من إدارة المنصة فور التأكيد.'
    }
  ];

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans selection:bg-blue-200" dir={isRTL ? 'rtl' : 'ltr'}>
      
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 bg-[#0B0F19]/90 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div 
            onClick={() => navigate('/')}
            className="cursor-pointer group flex items-center gap-3"
          >
            <DelixaLogo size="sm" theme="dark" variant="full" badgeText="EG" />
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/pricing')}
              className="text-xs sm:text-sm font-bold text-white bg-blue-600/20 text-blue-400 border border-blue-500/30 px-3 sm:px-4 py-2 rounded-xl"
            >
              الأسعار والباقات
            </button>
            <button
              onClick={() => navigate('/login')}
              className="text-xs sm:text-sm font-semibold text-slate-300 hover:text-white px-3 sm:px-4 py-2 rounded-xl hover:bg-white/5 transition-colors cursor-pointer"
            >
              تسجيل الدخول
            </button>
            <button
              onClick={() => navigate('/register-company')}
              className="text-xs sm:text-sm font-bold px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-lg shadow-blue-600/20 transition-all cursor-pointer hidden sm:flex items-center gap-1.5"
            >
              <span>ابدأ التجربة المجانية</span>
              <ArrowIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Header Section */}
      <section className="relative pt-16 pb-20 lg:pt-24 lg:pb-28 overflow-hidden bg-[#0B0F19] text-white">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[400px] opacity-25 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500 blur-[120px] rounded-full mix-blend-screen" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center">
          
          {/* 7-Day Trial Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs sm:text-sm font-bold mb-6 animate-in fade-in slide-in-from-bottom-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>تجربة مجانية 30 يوم عند التسجيل — بدون أي قيود</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight max-w-4xl">
            باقات اشتراك واضحة ومباشرة لشركات الشحن
          </h1>

          <p className="mt-6 text-base sm:text-xl text-slate-300 max-w-2xl mx-auto font-medium leading-relaxed">
            استثمر في منظومة تشغيلية سحابية متطورة تدير شحناتك ومناديبك ومتاجرك وتحصيلاتك النقدية بكفاءة متناهية وأعلى معايير الأمان.
          </p>

          <div className="mt-4 flex items-center justify-center gap-6 text-xs sm:text-sm text-slate-400 font-medium">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>لا توجد عمولات على الشحنات</span>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>تفعيل فوري خلال دقيقة</span>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>بيئة معزولة بالكامل</span>
            </span>
          </div>
        </div>
      </section>

      {/* Main Pricing Cards Section */}
      <section id="pricing-plans" className="relative -mt-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 z-10">
        {plansLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-96 rounded-3xl bg-white/5 border border-white/10 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {plans.map((plan) => {
              const highlight = plan.code === 'annual';
              return (
                <div
                  key={plan.id}
                  id={`plan-card-${plan.code}`}
                  className={
                    highlight
                      ? 'relative bg-gradient-to-b from-slate-900 to-[#0B0F19] text-white rounded-3xl p-6 sm:p-8 border-2 border-blue-500/80 shadow-2xl shadow-blue-500/20 flex flex-col justify-between lg:-translate-y-2'
                      : 'bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xl shadow-slate-200/50 flex flex-col justify-between hover:border-blue-300 transition-all duration-300'
                  }
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h2 className={`text-xl sm:text-2xl font-black ${highlight ? 'text-white' : 'text-slate-900'}`}>
                        {plan.name}
                      </h2>
                      {highlight && (
                        <span className="shrink-0 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[10px] font-black px-3 py-1 rounded-full flex items-center gap-1">
                          <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                          <span>الأكثر مبيعًا</span>
                        </span>
                      )}
                    </div>

                    <div className={`mt-4 mb-6 p-4 rounded-2xl flex items-baseline gap-2 ${highlight ? 'bg-white/5 border border-white/10' : 'bg-slate-50 border border-slate-100'}`}>
                      <span className={`text-3xl sm:text-4xl font-black ${highlight ? 'text-white' : 'text-slate-900'}`}>
                        {formatPrice(plan.price)}
                      </span>
                      <span className={`text-sm font-bold ${highlight ? 'text-slate-300' : 'text-slate-600'}`}>
                        {plan.currency === 'EGP' ? 'جنيه مصري' : plan.currency}
                      </span>
                      <span className={`text-xs font-semibold mr-auto ${highlight ? 'text-emerald-400' : 'text-emerald-600'}`}>
                        / {cycleLabel(plan.billing_cycle)}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {(plan.features && plan.features.length > 0 ? plan.features : sharedFeatures.slice(0, 6)).map((feat, idx) => (
                        <div key={idx} className={`flex items-start gap-2.5 text-xs sm:text-sm font-medium ${highlight ? 'text-slate-200' : 'text-slate-700'}`}>
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${highlight ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-emerald-50 text-emerald-600'}`}>
                            <Check className="w-3.5 h-3.5" />
                          </div>
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={`mt-8 pt-5 border-t ${highlight ? 'border-white/10' : 'border-slate-100'}`}>
                    <button
                      id={`select-plan-${plan.code}`}
                      onClick={() => navigate(`/register-company?plan=${plan.code}`)}
                      className={
                        highlight
                          ? 'w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-sm transition-all flex items-center justify-center gap-2 shadow-xl shadow-blue-600/30 cursor-pointer'
                          : 'w-full py-3.5 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-slate-900/10 cursor-pointer'
                      }
                    >
                      <span>ابدأ التجربة المجانية ({trialDays} يوم)</span>
                      <ArrowIcon className="w-4 h-4" />
                    </button>
                    <p className={`text-center text-[11px] font-medium mt-2.5 ${highlight ? 'text-slate-400' : 'text-slate-500'}`}>
                      لا يتطلب إدخال بيانات بطاقة دفع عند البدء
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Feature Highlights Grid */}
      <section className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold mb-3 border border-blue-100">
            <Layers className="w-4 h-4" />
            <span>نظام شامل 100%</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
            جميع الميزات متضمنة في كل الباقات
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-600 font-medium">
            لا قيود على الشحنات ولا تعطيل للميزات الأساسية. DELIXA تمنحك القوة الكاملة لإدارة أعمالك.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-3xl bg-slate-50 border border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-4">
              <Truck className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">إدارة أسطول المناديب</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              إسناد فوري للشحنات، متابعة حالة التسليم، تطبيق هاتف للمناديب مع التحصيل النقدي ومحاولات التوصيل.
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-slate-50 border border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4">
              <Store className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">إدارة حسابات المتاجر والتجار</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              تحديد أسعار الشحن المخصصة لكل تاجر، احتساب صافي المستحقات، وسجل تسويات تفصيلي قابل للطباعة والتصدير.
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-slate-50 border border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center mb-4">
              <BarChart3 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">تقارير وأرباح وتحصيلات دقيقة</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              متابعة حركة السيولة النقدية (COD)، نسب النجاح والتسليم، وتحليلات مالية متقدمة لتطوير أعمالك.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-16 bg-slate-50 border-t border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-blue-100/60 text-blue-800 text-xs font-bold mb-2">
              <HelpCircle className="w-4 h-4" />
              <span>الأسئلة الشائعة</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
              إجابات على استفساراتك حول الباقات والاشتراك
            </h2>
          </div>

          <div className="space-y-4">
            {faqs.map((faq, index) => (
              <div 
                key={index}
                className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs transition-colors"
              >
                <button
                  onClick={() => toggleFaq(index)}
                  className="w-full p-5 text-start flex items-center justify-between gap-4 font-bold text-slate-900 text-sm sm:text-base cursor-pointer hover:bg-slate-50/80 transition-colors"
                >
                  <span>{faq.q}</span>
                  <ChevronDown className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-200 ${openFaqIndex === index ? 'rotate-180 text-blue-600' : ''}`} />
                </button>
                {openFaqIndex === index && (
                  <div className="px-5 pb-5 text-xs sm:text-sm text-slate-600 leading-relaxed font-medium border-t border-slate-100 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Box */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-[#0B0F19] to-slate-900 text-white rounded-3xl p-8 sm:p-12 text-center flex flex-col items-center relative overflow-hidden shadow-2xl">
          <div className="relative z-10 max-w-2xl">
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
              ابدأ تجربتك المجانية لمدة 30 يوم الآن
            </h2>
            <p className="mt-4 text-xs sm:text-base text-slate-300 font-medium leading-relaxed">
              انضم لشركات الشحن الرائدة التي تعتمد على DELIXA لإدارة عملياتها اليومية بدقة واحترافية.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                onClick={() => navigate('/register-company')}
                className="w-full sm:w-auto px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm sm:text-base rounded-2xl shadow-lg shadow-blue-600/30 hover:scale-105 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>إنشاء حساب شركة وتفعيل التجربة</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
              <button
                onClick={() => navigate('/login')}
                className="w-full sm:w-auto px-6 py-4 bg-white/10 hover:bg-white/20 text-white font-bold text-sm sm:text-base rounded-2xl border border-white/20 transition-colors cursor-pointer"
              >
                تسجيل الدخول
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-white border-t border-slate-200 py-10 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <DelixaLogo size="sm" variant="image-only" />
            <span className="font-bold text-slate-700">DELIXA Logistics Platform</span>
          </div>
          <p>© 2026 DELIXA. جميع الحقوق محفوظة لشركات الشحن والخدمات اللوجستية.</p>
        </div>
      </footer>

    </div>
  );
};
