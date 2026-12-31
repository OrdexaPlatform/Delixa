import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { VideoGuideBanner } from '../components/common/VideoGuideBanner';
import { DELIXA_WORDMARK_URL } from '../components/common/DelixaLogo';
import { Globe, ArrowLeft, Building2, Sparkles, Truck, Gift } from 'lucide-react';
import { HeroVisual } from '../components/landing/HeroVisual';
import { LogosSection } from '../components/landing/LogosSection';
import { StatsSection } from '../components/landing/StatsSection';
import { FeaturesSection } from '../components/landing/FeaturesSection';
import { motion } from 'framer-motion';

interface LandingPageProps {
  navigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ navigate }) => {
  const { language, setLanguage, t } = useLanguage();
  const { switchDemoUser } = useAuth();

  return (
    <div className="min-h-screen bg-[#0B0F19] flex flex-col font-sans selection:bg-blue-500/30 text-slate-50 overflow-x-hidden" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      
      {/* Header */}
      <header className="fixed top-0 inset-x-0 z-50 bg-[#0B0F19]/80 backdrop-blur-xl border-b border-white/5 transition-all">
        <div className="max-w-7xl mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src={DELIXA_WORDMARK_URL} alt="DELIXA" className="h-7 brightness-0 invert" />
          </div>
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              id="landing-pricing-btn"
              onClick={() => navigate('/pricing')}
              className="text-sm font-semibold px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white transition-colors border border-white/10 cursor-pointer"
            >
              الأسعار
            </button>
            <button
              id="landing-login-btn"
              onClick={() => navigate('/login')}
              className="hidden sm:flex text-sm font-semibold px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white transition-colors border border-white/10 cursor-pointer"
            >
              دخول الشركات
            </button>
            <button
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="text-sm font-semibold px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white transition-colors border border-white/10 cursor-pointer"
            >
              <Globe className="w-4 h-4 inline-block mr-1 ml-1" />
              {language === 'ar' ? 'EN' : 'العربية'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-40 lg:pb-24 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-8 items-center">
            
            {/* Text Content */}
            <div className="relative z-20 flex flex-col text-right lg:pl-12 items-end lg:items-start">
              
              {/* LARGE LOGO (Restored) */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-8 w-full flex justify-end lg:justify-start"
              >
                <img
                  src={DELIXA_WORDMARK_URL}
                  alt="DELIXA"
                  className="h-24 sm:h-32 md:h-40 w-auto object-contain brightness-0 invert drop-shadow-2xl select-none pointer-events-none"
                  referrerPolicy="no-referrer"
                  loading="eager"
                />
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-sm font-bold w-fit mb-8"
              >
                <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                منصة لوجستية متكاملة
              </motion.div>

              {/* free period highlight: 15 days from the first shipment */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 }}
                id="landing-trial-highlight"
                className="mb-6 w-full max-w-xl rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 sm:px-5 sm:py-4 flex items-start gap-3"
              >
                <span className="shrink-0 mt-0.5 w-9 h-9 rounded-xl bg-emerald-400/20 border border-emerald-300/30 flex items-center justify-center">
                  <Gift className="w-5 h-5 text-emerald-300" />
                </span>
                <span className="text-right">
                  <span className="block text-base sm:text-lg font-black text-emerald-200">
                    ١٥ يوم تجربة مجانية من تاريخ إنشاء الحساب — وكل مميزات المنصة مفتوحة بالكامل
                  </span>
                  <span className="block text-xs sm:text-sm text-emerald-100/80 font-medium mt-0.5">
                    من غير بطاقة بنكية ومن غير أي التزام. سجّل، وجرّب كل حاجة من أول يوم.
                  </span>
                </span>
              </motion.div>
              
              <motion.h1 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="text-4xl sm:text-5xl lg:text-7xl font-black tracking-tight text-white leading-[1.15] mb-6 text-right lg:text-right"
              >
                إدارة شحناتك بالكامل.<br/>
                <span className="text-transparent bg-clip-text bg-gradient-to-l from-blue-400 to-emerald-400">من الطلب حتى التسليم.</span>
              </motion.h1>
              
              <motion.p 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="text-lg sm:text-xl text-slate-400 leading-relaxed mb-10 max-w-xl text-right lg:text-right"
              >
                منصة ذكية تساعد شركات الشحن على إدارة الشحنات، المندوبين، التجار، عمليات التوصيل والمرتجعات من مكان واحد.
              </motion.p>
              
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex flex-col sm:flex-row items-center justify-end lg:justify-start gap-4 w-full sm:w-auto"
              >
                <button
                  onClick={() => navigate('/register-company')}
                  className="w-full sm:w-auto px-8 py-4 bg-white hover:bg-slate-100 text-slate-900 font-bold text-base rounded-2xl shadow-[0_0_40px_rgba(255,255,255,0.2)] hover:shadow-[0_0_60px_rgba(255,255,255,0.3)] transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>ابدأ تجربتك المجانية</span>
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => { switchDemoUser('adminCompanyA'); navigate('/dashboard'); }}
                  className="w-full sm:w-auto px-8 py-4 bg-white/5 hover:bg-white/10 text-white border border-white/10 font-bold text-base rounded-2xl transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Building2 className="w-5 h-5 text-blue-400" />
                  <span>شاهد كيف تعمل DELIXA</span>
                </button>
              </motion.div>

            {/* Video guide banner: right under the hero CTAs so it is visible
                without scrolling on both mobile and desktop */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="mt-6 w-full max-w-xl"
            >
              <VideoGuideBanner variant="landing" onClick={() => navigate('/videos')} />
            </motion.div>
            </div>

            {/* Visual Content (Animated Logistics Scene) */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.4, duration: 0.8 }}
              className="relative z-10 hidden sm:block lg:block"
            >
              <HeroVisual />
            </motion.div>
            
            {/* Mobile simplified visual */}
            <div className="sm:hidden w-full relative z-10 -mt-8">
               <HeroVisual />
            </div>

          </div>

          {/* Demo Bar (Moved below hero content) */}
          <motion.div 
             initial={{ opacity: 0, y: 20 }}
             animate={{ opacity: 1, y: 0 }}
             transition={{ delay: 0.5 }}
             className="mt-16 w-full max-w-4xl mx-auto p-1 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-xl"
          >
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
          </motion.div>
        </div>
      </section>

      {/* Logos Strip */}
      <LogosSection />

      {/* Features with Scroll Animations */}
      <FeaturesSection />

      {/* Stats / Social Proof */}
      <StatsSection />

      {/* Footer */}
      <footer className="mt-auto bg-[#0B0F19] border-t border-white/5 py-12 text-center">
        <div className="max-w-7xl mx-auto px-4 flex flex-col items-center justify-center gap-6">
          <img src={DELIXA_WORDMARK_URL} alt="DELIXA" className="h-8 object-contain opacity-30 grayscale" />
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-semibold">
            <button onClick={() => navigate('/terms')} className="text-slate-300 hover:text-white transition-colors cursor-pointer">شروط الاستخدام</button>
            <button onClick={() => navigate('/privacy')} className="text-slate-300 hover:text-white transition-colors cursor-pointer">سياسة الخصوصية</button>
            <button onClick={() => navigate('/refund-policy')} className="text-slate-300 hover:text-white transition-colors cursor-pointer">سياسة الاسترجاع والإلغاء</button>
            <a href="mailto:delixa.support@gmail.com" className="text-slate-300 hover:text-white transition-colors">تواصل معنا</a>
          </div>
          <p className="text-sm font-medium text-slate-600">© ٢٠٢٦ منصة ديليكسا. جميع الحقوق محفوظة.</p>
        </div>
      </footer>

    </div>
  );
};
