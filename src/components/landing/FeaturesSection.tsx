import React from 'react';
import { motion } from 'framer-motion';
import { Package, Truck, RotateCcw, BarChart3, ArrowLeft } from 'lucide-react';

const FeatureBlock = ({ title, description, icon: Icon, children, reversed = false }) => {
  return (
    <div className={`flex flex-col ${reversed ? 'lg:flex-row-reverse' : 'lg:flex-row'} gap-12 items-center py-24 border-b border-white/5`}>
      <div className="flex-1 space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
          <Icon className="w-8 h-8 text-blue-400" />
        </div>
        <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">{title}</h2>
        <p className="text-lg text-slate-400 leading-relaxed max-w-xl">
          {description}
        </p>
      </div>
      <div className="flex-1 w-full max-w-xl">
        <div className="relative aspect-square md:aspect-video rounded-3xl bg-slate-900 border border-white/10 overflow-hidden shadow-2xl flex items-center justify-center">
          {/* Abstract glow */}
          <div className="absolute inset-0 bg-gradient-to-tr from-blue-500/5 to-transparent pointer-events-none" />
          {children}
        </div>
      </div>
    </div>
  );
};

export const FeaturesSection = () => {
  return (
    <div className="bg-[#0B0F19] relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Feature 1: Shipment Management */}
        <FeatureBlock 
          title="إدارة متكاملة للشحنات" 
          description="تتبع كل شحنة من لحظة إنشاء الطلب لدى التاجر حتى وصولها ليد العميل. واجهة لوحة تحكم تعرض لك حالات الشحنات لحظة بلحظة مع إمكانية الفلترة السريعة وتحديث الحالات."
          icon={Package}
        >
          <div className="w-full h-full p-8 flex flex-col justify-center gap-4 relative">
            {[1, 2, 3].map((i) => (
              <motion.div 
                key={i}
                initial={{ opacity: 0, x: 50 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ delay: i * 0.2 }}
                className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center justify-between backdrop-blur-md"
              >
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${i === 1 ? 'bg-emerald-500/20 text-emerald-400' : i === 2 ? 'bg-amber-500/20 text-amber-400' : 'bg-blue-500/20 text-blue-400'}`}>
                    <Package className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-white font-mono text-sm">AWB-{9284 + i}</div>
                    <div className="text-slate-400 text-xs">{i === 1 ? 'تم التسليم' : i === 2 ? 'في الطريق' : 'شحنة جديدة'}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-white font-bold text-sm">350 EGP</div>
                </div>
              </motion.div>
            ))}
          </div>
        </FeatureBlock>

        {/* Feature 2: Courier Management */}
        <FeatureBlock 
          title="توزيع وتتبع المندوبين" 
          description="تخصيص الشحنات للمندوبين بضغطة زر. راقب أداء أسطولك، وتتبع عمليات التوصيل اليومية، وتأكد من كفاءة التوزيع بناءً على المناطق الجغرافية."
          icon={Truck}
          reversed
        >
          <div className="w-full h-full p-8 flex items-center justify-center relative">
             <div className="relative w-full max-w-sm h-64 border border-white/10 rounded-3xl bg-slate-800/50 p-6 flex flex-col">
               <div className="text-white/50 text-xs font-bold mb-4">الأسطول النشط</div>
               
               <div className="flex-1 relative">
                 <motion.div 
                   animate={{ y: [0, -10, 0] }}
                   transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                   className="absolute top-0 left-4 w-12 h-12 bg-white/10 rounded-2xl border border-white/20 flex items-center justify-center shadow-xl"
                 >
                   <Truck className="w-6 h-6 text-white" />
                 </motion.div>

                 <motion.div 
                   animate={{ y: [0, 15, 0] }}
                   transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
                   className="absolute bottom-4 right-10 w-12 h-12 bg-blue-500/20 rounded-2xl border border-blue-500/40 flex items-center justify-center shadow-xl"
                 >
                   <Truck className="w-6 h-6 text-blue-400" />
                 </motion.div>

                 {/* Connecting lines */}
                 <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-20">
                   <path d="M 50 20 L 200 120" stroke="white" strokeWidth="2" strokeDasharray="4 4" fill="none" />
                 </svg>

                 <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center border border-emerald-500/40">
                   <Package className="w-6 h-6 text-emerald-400" />
                 </div>
               </div>
             </div>
          </div>
        </FeatureBlock>

        {/* Feature 3: Returns & Recovery */}
        <FeatureBlock 
          title="إدارة المرتجعات بذكاء" 
          description="لا تضيع أي شحنة مرتجعة. نظامنا يوفر سير عمل واضح للتعامل مع محاولات التوصيل الفاشلة، إعادة الجدولة، وتسجيل المرتجعات مع إصدار فواتير دقيقة للتجار."
          icon={RotateCcw}
        >
          <div className="w-full h-full flex items-center justify-center p-8">
            <div className="flex items-center gap-4">
              <motion.div 
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                className="bg-rose-500/10 border border-rose-500/30 p-4 rounded-2xl flex flex-col items-center gap-2"
              >
                <div className="w-10 h-10 rounded-full bg-rose-500/20 flex items-center justify-center">
                   <Package className="w-5 h-5 text-rose-400" />
                </div>
                <span className="text-rose-400 text-xs font-bold">تعذر التسليم</span>
              </motion.div>
              
              <ArrowLeft className="w-6 h-6 text-white/30" />

              <motion.div 
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.3 }}
                className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-2xl flex flex-col items-center gap-2"
              >
                <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                   <RotateCcw className="w-5 h-5 text-amber-400" />
                </div>
                <span className="text-amber-400 text-xs font-bold">إعادة جدولة</span>
              </motion.div>

              <ArrowLeft className="w-6 h-6 text-white/30" />

              <motion.div 
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 0.6 }}
                className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-2xl flex flex-col items-center gap-2"
              >
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                   <Package className="w-5 h-5 text-emerald-400" />
                </div>
                <span className="text-emerald-400 text-xs font-bold">تم التسليم</span>
              </motion.div>
            </div>
          </div>
        </FeatureBlock>

        {/* Feature 4: Analytics */}
        <FeatureBlock 
          title="تحليلات وتسويات مالية" 
          description="لوحات معلومات تفصيلية تمنحك رؤية شاملة لأداء شركتك. احسب مستحقات التجار ومصاريف الشحن بشكل آلي، وصدر تقارير مالية دقيقة بضغطة زر."
          icon={BarChart3}
          reversed
        >
          <div className="w-full h-full p-8 flex items-end justify-between gap-4 pt-24">
            {[40, 70, 45, 90, 65, 100].map((height, i) => (
              <motion.div
                key={i}
                initial={{ height: 0 }}
                whileInView={{ height: `${height}%` }}
                viewport={{ once: true }}
                transition={{ duration: 1, delay: i * 0.1, ease: "easeOut" }}
                className={`w-full rounded-t-xl ${i === 5 ? 'bg-blue-500' : 'bg-white/10'} relative group`}
              >
                {i === 5 && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.5 }}
                    className="absolute -top-10 left-1/2 -translate-x-1/2 bg-white px-3 py-1 rounded-lg text-slate-900 font-bold text-sm whitespace-nowrap"
                  >
                    +24%
                  </motion.div>
                )}
              </motion.div>
            ))}
          </div>
        </FeatureBlock>

      </div>
    </div>
  );
};
