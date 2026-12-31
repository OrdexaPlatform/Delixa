import React from 'react';
import { motion } from 'framer-motion';

export const StatsSection = () => {
  return (
    <div className="py-20 bg-[#0B0F19] relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-center">
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="p-8 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-sm"
          >
            <div className="text-4xl md:text-5xl font-black text-white mb-2">25+</div>
            <div className="text-blue-400 font-semibold mb-4">شركات شحن</div>
            <p className="text-slate-400 text-sm leading-relaxed">
              تدير عملياتها اليومية داخل مساحة عمل معزولة خاصة بها.
            </p>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="p-8 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-sm"
          >
            <div className="text-4xl md:text-5xl font-black text-white mb-2">10K+</div>
            <div className="text-emerald-400 font-semibold mb-4">شحنات تحت الإدارة</div>
            <p className="text-slate-400 text-sm leading-relaxed">
              من الإنشاء حتى التسليم، مع تتبع لحظي لكل شحنة.
            </p>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="p-8 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-sm"
          >
            <div className="text-4xl md:text-5xl font-black text-white mb-2">95%</div>
            <div className="text-amber-400 font-semibold mb-4">نجاح التسليم</div>
            <p className="text-slate-400 text-sm leading-relaxed">
              مسارات محسّنة وإشعارات تلقائية ترفع نسبة نجاح التسليم.
            </p>
          </motion.div>

        </div>
      </div>
    </div>
  );
};
