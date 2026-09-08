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
            <div className="text-blue-400 font-semibold mb-4">Shipping Companies</div>
            <p className="text-slate-400 text-sm leading-relaxed">
              Managing their daily operations through our isolated multi-tenant architecture.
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
            <div className="text-emerald-400 font-semibold mb-4">Shipments Managed</div>
            <p className="text-slate-400 text-sm leading-relaxed">
              Processed seamlessly from creation to delivery with real-time tracking.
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
            <div className="text-amber-400 font-semibold mb-4">Delivery Success</div>
            <p className="text-slate-400 text-sm leading-relaxed">
              Optimized routes and automated notifications ensure higher success rates.
            </p>
          </motion.div>

        </div>
      </div>
    </div>
  );
};
