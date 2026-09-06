import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import {
  Truck,
  Building2,
  Users,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Lock,
  Database,
  Globe,
  Zap,
  BarChart3
} from 'lucide-react';
import { DELIXA_LOGO_URL } from '../components/common/DelixaLogo';

interface LandingPageProps {
  navigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ navigate }) => {
  const { t, isRTL, language, setLanguage } = useLanguage();
  const { switchDemoUser } = useAuth();
  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans selection:bg-blue-200">
      
      {/* Top Navbar */}
      <header className="absolute top-0 w-full z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/pricing')}
              className="text-xs sm:text-sm font-bold px-4 py-2 rounded-xl bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 border border-blue-400/30 backdrop-blur-md transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>الأسعار والباقات</span>
            </button>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/pricing')}
              className="hidden md:flex text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              الباقات ومميزات المنصة
            </button>
            <button
              onClick={() => navigate('/login')}
              className="text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-colors border border-white/10 cursor-pointer"
            >
              دخول الشركات
            </button>
            <button
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="text-sm font-semibold px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition-colors border border-white/10 cursor-pointer"
            >
              <Globe className="w-4 h-4 inline-block mr-1 ml-1" />
              {language === 'ar' ? 'EN' : 'العربية'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section (Deep SaaS Dark) */}
      <section className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 overflow-hidden bg-[#0B0F19]">
        {/* Abstract Background Elements */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] opacity-30 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-indigo-500 blur-[100px] rounded-full mix-blend-screen" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center">
          
          {/* HUGE DELIXA HERO LOGO - 4X ENLARGED RESPONSIVE */}
          <div className="mb-8 sm:mb-12 md:mb-14 w-full flex justify-center px-2">
             <img 
               src={DELIXA_LOGO_URL} 
               alt="DELIXA" 
               className="h-32 sm:h-48 md:h-64 lg:h-80 xl:h-96 w-auto max-w-[92vw] md:max-w-4xl lg:max-w-5xl object-contain drop-shadow-2xl brightness-0 invert select-none pointer-events-none"
               referrerPolicy="no-referrer"
               loading="eager"
             />
          </div>

          {/* Main Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-7xl font-black tracking-tight text-white leading-[1.1] max-w-4xl">
            إدارة احترافية متكاملة لأسطول الشحن والتجار
          </h1>
          
          <p className="mt-8 text-lg sm:text-xl text-slate-300 leading-relaxed max-w-2xl mx-auto font-medium">
            منصة <strong className="text-white">DELIXA</strong> تمنح شركتك مساحة عمل سحابية معزولة تماماً (Multi-Tenant) لإدارة عمليات التوصيل، التحصيلات النقدية (COD)، والمتاجر بدقة وأمان فائق.
          </p>

          {/* Main CTAs */}
          <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4 w-full px-4 sm:px-0">
            <button
              onClick={() => navigate('/register-company')}
              className="w-full sm:w-auto px-8 py-4 bg-white hover:bg-slate-100 text-slate-900 font-bold text-base rounded-2xl shadow-[0_0_40px_rgba(255,255,255,0.3)] hover:scale-105 transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{t.registerCompanyLink}</span>
              <ArrowIcon className="w-5 h-5" />
            </button>
            <button
              onClick={() => navigate('/login')}
              className="w-full sm:w-auto px-8 py-4 bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-md font-bold text-base rounded-2xl transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Building2 className="w-5 h-5 text-blue-400" />
              <span>{t.loginTitle}</span>
            </button>
          </div>

          {/* Demo Bar */}
          <div className="mt-16 w-full max-w-3xl p-1 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-xl">
            <div className="p-5 sm:p-6 text-sm text-slate-300">
              <div className="font-bold text-white mb-4 flex items-center justify-center gap-2 text-base">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <span>استكشف المنصة عبر الحسابات التجريبية</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  onClick={() => { switchDemoUser('adminCompanyA'); navigate('/dashboard'); }}
                  className="p-3 sm:p-4 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-blue-300 font-semibold transition-all hover:-translate-y-1"
                >
                  الشركة A (إدارة)
                </button>
                <button
                  onClick={() => { switchDemoUser('adminCompanyB'); navigate('/dashboard'); }}
                  className="p-3 sm:p-4 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 text-indigo-300 font-semibold transition-all hover:-translate-y-1"
                >
                  الشركة B (عزل)
                </button>
                <button
                  onClick={() => { switchDemoUser('courierA'); navigate('/courier/dashboard'); }}
                  className="p-3 sm:p-4 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 font-semibold transition-all hover:-translate-y-1 flex items-center justify-center gap-2"
                >
                  <Truck className="w-4 h-4" />
                  مندوب توصيل
                </button>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* Value Pillars Section */}
      <section className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
            بنية تحتية مصممة للنمو السريع
          </h2>
          <p className="mt-4 text-lg text-slate-600">
            أدوات متطورة تغطي كافة احتياجات شركات الشحن الحديثة.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            { icon: Lock, title: "عزل تام (Multi-Tenancy)", desc: "كل شركة تعمل في بيئة معزولة تماماً تضمن سرية البيانات المالية وسجلات المتاجر.", color: "text-blue-600", bg: "bg-blue-50" },
            { icon: Zap, title: "أداء فائق السرعة", desc: "بنية تحتية تعتمد على تقنيات حديثة لضمان سرعة الاستجابة حتى مع آلاف الشحنات يومياً.", color: "text-amber-600", bg: "bg-amber-50" },
            { icon: BarChart3, title: "تسويات مالية دقيقة", desc: "نظام مالي متكامل يحسب مستحقات التجار بناءً على التحصيلات ونسب التوصيل تلقائياً.", color: "text-emerald-600", bg: "bg-emerald-50" }
          ].map((feature, i) => (
            <div key={i} className="bg-white p-8 rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/40 hover:-translate-y-1 transition-transform duration-300">
              <div className={`w-14 h-14 rounded-2xl ${feature.bg} ${feature.color} flex items-center justify-center mb-6`}>
                <feature.icon className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-3">{feature.title}</h3>
              <p className="text-slate-600 leading-relaxed font-medium">{feature.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-white border-t border-slate-100 py-10 text-center">
        <div className="max-w-7xl mx-auto px-4 flex flex-col items-center justify-center gap-6">
          <img src={DELIXA_LOGO_URL} alt="DELIXA" className="h-8 object-contain opacity-50 grayscale" />
          <p className="text-sm font-medium text-slate-500">© 2026 DELIXA. جميع الحقوق محفوظة.</p>
        </div>
      </footer>
    </div>
  );
};
