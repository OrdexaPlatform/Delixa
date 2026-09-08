import React from 'react';
import { motion } from 'framer-motion';
import { AnimatedLogisticsScene } from './AnimatedLogisticsScene';
import { TrendingUp, Users, Package, Percent } from 'lucide-react';

export const HeroVisual = () => {
  return (
    <div className="relative w-full max-w-4xl mx-auto py-10">
      
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-blue-500/20 blur-[100px] rounded-full mix-blend-screen pointer-events-none" />

      {/* Main Animated Scene */}
      <AnimatedLogisticsScene />

      {/* Floating Cards */}
      <motion.div 
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-4 -left-4 md:-left-12 bg-white/10 backdrop-blur-xl border border-white/10 p-3 rounded-2xl shadow-xl flex items-center gap-3 z-20"
      >
        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
          <TrendingUp className="w-5 h-5 text-emerald-400" />
        </div>
        <div>
          <div className="text-white font-bold text-sm">+18%</div>
          <div className="text-white/60 text-[10px] uppercase font-semibold">Success Rate</div>
        </div>
      </motion.div>

      <motion.div 
        animate={{ y: [0, 10, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        className="absolute bottom-10 -right-4 md:-right-12 bg-white/10 backdrop-blur-xl border border-white/10 p-3 rounded-2xl shadow-xl flex items-center gap-3 z-20"
      >
        <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
          <Package className="w-5 h-5 text-blue-400" />
        </div>
        <div>
          <div className="text-white font-bold text-sm">1,248</div>
          <div className="text-white/60 text-[10px] uppercase font-semibold">Orders Today</div>
        </div>
      </motion.div>

      <motion.div 
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        className="absolute top-1/2 -right-6 md:-right-16 -translate-y-1/2 bg-white/10 backdrop-blur-xl border border-white/10 p-3 rounded-2xl shadow-xl flex items-center gap-3 z-20"
      >
        <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center">
          <Users className="w-5 h-5 text-purple-400" />
        </div>
        <div>
          <div className="text-white font-bold text-sm">87</div>
          <div className="text-white/60 text-[10px] uppercase font-semibold">Active Couriers</div>
        </div>
      </motion.div>

      <motion.div 
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
        className="absolute bottom-20 -left-6 md:-left-16 bg-white/10 backdrop-blur-xl border border-white/10 p-3 rounded-2xl shadow-xl flex items-center gap-3 z-20"
      >
        <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
          <Percent className="w-5 h-5 text-amber-400" />
        </div>
        <div>
          <div className="text-white font-bold text-sm">94.8%</div>
          <div className="text-white/60 text-[10px] uppercase font-semibold">Delivery Success</div>
        </div>
      </motion.div>

    </div>
  );
};
