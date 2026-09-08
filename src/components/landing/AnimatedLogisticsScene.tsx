import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Package, Truck, Smartphone, CheckCircle2, RotateCcw, AlertTriangle, ShieldCheck, MapPin, Search } from 'lucide-react';

const SCENARIOS = [
  { id: 'success', steps: ['new', 'assigned', 'delivery', 'confirm', 'success'] },
  { id: 'reschedule', steps: ['new', 'delivery', 'unavailable', 'reschedule'] },
  { id: 'return', steps: ['new', 'delivery', 'failed', 'return'] },
];

export const AnimatedLogisticsScene = () => {
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const currentScenario = SCENARIOS[scenarioIndex];
    
    if (stepIndex < currentScenario.steps.length) {
      const timer = setTimeout(() => {
        setStepIndex(prev => prev + 1);
      }, 2500); // 2.5s per step
      return () => clearTimeout(timer);
    } else {
      const timer = setTimeout(() => {
        setStepIndex(0);
        setScenarioIndex((prev) => (prev + 1) % SCENARIOS.length);
      }, 2000); // Wait 2s before next scenario
      return () => clearTimeout(timer);
    }
  }, [stepIndex, scenarioIndex]);

  const currentScenario = SCENARIOS[scenarioIndex];
  const currentStep = currentScenario.steps[stepIndex] || currentScenario.steps[currentScenario.steps.length - 1];

  return (
    <div className="relative w-full max-w-2xl mx-auto h-[450px] bg-slate-900/50 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 overflow-hidden flex flex-col items-center justify-center shadow-2xl">
      {/* Background Map Graphic (Abstract) */}
      <div className="absolute inset-0 opacity-10 pointer-events-none flex items-center justify-center">
        <svg viewBox="0 0 400 400" className="w-[120%] h-[120%]">
          <path d="M50 200 Q 150 50, 250 200 T 450 200" fill="none" stroke="white" strokeWidth="2" strokeDasharray="10 10" />
          <path d="M50 300 Q 200 400, 300 250 T 450 150" fill="none" stroke="white" strokeWidth="2" strokeDasharray="10 10" />
        </svg>
      </div>

      {/* Mini Dashboard Header */}
      <div className="absolute top-4 left-4 right-4 h-12 bg-white/5 border border-white/10 rounded-2xl flex items-center px-4 justify-between backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-red-500" />
          <div className="w-3 h-3 rounded-full bg-amber-500" />
          <div className="w-3 h-3 rounded-full bg-emerald-500" />
        </div>
        <div className="font-mono text-xs text-white/50 tracking-wider">DELIXA CONTROL CENTER</div>
        <div className="w-6 h-6 rounded-full bg-blue-500/20 flex items-center justify-center border border-blue-500/30">
          <ShieldCheck className="w-3 h-3 text-blue-400" />
        </div>
      </div>

      <div className="relative w-full h-full flex flex-col items-center justify-center mt-12 z-10">
        <AnimatePresence mode="wait">
          {/* STEP: NEW SHIPMENT */}
          {currentStep === 'new' && (
            <motion.div
              key="new"
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9 }}
              className="flex flex-col items-center"
            >
              <div className="w-20 h-20 bg-blue-500/20 rounded-2xl border border-blue-500/50 flex items-center justify-center mb-4 relative overflow-hidden">
                <motion.div 
                  animate={{ y: [0, -5, 0] }} 
                  transition={{ repeat: Infinity, duration: 2 }}
                >
                  <Package className="w-10 h-10 text-blue-400" />
                </motion.div>
                <div className="absolute inset-0 bg-gradient-to-tr from-blue-500/20 to-transparent" />
              </div>
              <div className="bg-white/10 backdrop-blur-md px-4 py-2 rounded-xl border border-white/10">
                <span className="text-white font-bold text-sm tracking-wide">NEW SHIPMENT</span>
              </div>
            </motion.div>
          )}

          {/* STEP: ASSIGNING COURIER */}
          {currentStep === 'assigned' && (
            <motion.div
              key="assigned"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="flex flex-col items-center w-full"
            >
              <div className="text-white/70 text-xs font-bold mb-6 tracking-widest uppercase">Assigning Courier...</div>
              <div className="flex gap-4 mb-8">
                {[1, 2, 3].map((i) => (
                  <motion.div
                    key={i}
                    animate={i === 2 ? { y: -10, scale: 1.1, borderColor: 'rgba(52, 211, 153, 0.5)', backgroundColor: 'rgba(52, 211, 153, 0.1)' } : {}}
                    className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-1"
                  >
                    <Truck className={`w-5 h-5 ${i === 2 ? 'text-emerald-400' : 'text-white/40'}`} />
                    <span className="text-[10px] text-white/50 font-mono">C-{i}</span>
                  </motion.div>
                ))}
              </div>
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="bg-emerald-500/20 backdrop-blur-md px-4 py-2 rounded-xl border border-emerald-500/50 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-100 font-bold text-sm tracking-wide">COURIER ASSIGNED</span>
              </motion.div>
            </motion.div>
          )}

          {/* STEP: OUT FOR DELIVERY (MAP ROUTE) */}
          {currentStep === 'delivery' && (
            <motion.div
              key="delivery"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="relative w-full h-full flex items-center justify-center"
            >
              <div className="absolute left-10 flex flex-col items-center gap-2">
                <div className="w-12 h-12 bg-white/10 rounded-xl border border-white/20 flex items-center justify-center">
                  <Package className="w-6 h-6 text-white/80" />
                </div>
                <span className="text-[10px] text-white/50 font-bold">HUB</span>
              </div>

              <div className="absolute right-10 flex flex-col items-center gap-2">
                <div className="w-12 h-12 bg-white/10 rounded-xl border border-white/20 flex items-center justify-center">
                  <MapPin className="w-6 h-6 text-white/80" />
                </div>
                <span className="text-[10px] text-white/50 font-bold">CUSTOMER</span>
              </div>

              {/* Animated Route Line */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                <motion.path
                  d="M 80 180 C 150 180, 200 100, 300 180"
                  fill="none"
                  stroke="rgba(255,255,255,0.2)"
                  strokeWidth="4"
                  strokeDasharray="8 8"
                />
                <motion.path
                  d="M 80 180 C 150 180, 200 100, 300 180"
                  fill="none"
                  stroke="#60A5FA"
                  strokeWidth="4"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 2, ease: "easeInOut" }}
                />
              </svg>

              {/* Moving Courier */}
              <motion.div
                initial={{ offsetDistance: "0%" }}
                animate={{ offsetDistance: "100%" }}
                transition={{ duration: 2, ease: "easeInOut" }}
                style={{ 
                  offsetPath: "path('M 80 180 C 150 180, 200 100, 300 180')",
                  position: 'absolute',
                  top: 0,
                  left: 0
                }}
                className="w-10 h-10 bg-blue-600 rounded-xl shadow-lg flex items-center justify-center z-10 border border-blue-400 -translate-x-1/2 -translate-y-1/2"
              >
                <Truck className="w-5 h-5 text-white" />
              </motion.div>
              
              <div className="absolute bottom-10 bg-blue-500/20 backdrop-blur-md px-4 py-2 rounded-xl border border-blue-500/50">
                <span className="text-blue-100 font-bold text-sm tracking-wide">OUT FOR DELIVERY</span>
              </div>
            </motion.div>
          )}

          {/* STEP: CUSTOMER CONFIRMATION */}
          {currentStep === 'confirm' && (
            <motion.div
              key="confirm"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center"
            >
              <div className="w-48 h-64 bg-slate-950 rounded-3xl border-4 border-slate-700 p-3 relative flex flex-col overflow-hidden shadow-2xl">
                <div className="w-12 h-1 bg-slate-700 rounded-full mx-auto mb-4" />
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-12 h-12 bg-blue-500/20 rounded-full flex items-center justify-center">
                    <Smartphone className="w-6 h-6 text-blue-400" />
                  </div>
                  <h3 className="text-white text-sm font-bold">Your delivery is here</h3>
                  <p className="text-slate-400 text-[10px]">Please confirm receipt of your package</p>
                  
                  <motion.button
                    initial={{ scale: 1 }}
                    animate={{ scale: [1, 0.95, 1], backgroundColor: ["#2563EB", "#1D4ED8", "#10B981"] }}
                    transition={{ delay: 1, duration: 0.5 }}
                    className="mt-4 px-6 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl w-full"
                  >
                    CONFIRM
                  </motion.button>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP: SUCCESS */}
          {currentStep === 'success' && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4"
            >
              <div className="w-24 h-24 bg-emerald-500/20 rounded-full border-2 border-emerald-500/50 flex items-center justify-center relative">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", bounce: 0.5, delay: 0.2 }}
                >
                  <CheckCircle2 className="w-12 h-12 text-emerald-400" />
                </motion.div>
                {/* Ripple effects */}
                <motion.div
                  initial={{ scale: 1, opacity: 0.5 }}
                  animate={{ scale: 2, opacity: 0 }}
                  transition={{ duration: 1, repeat: Infinity }}
                  className="absolute inset-0 rounded-full border border-emerald-500"
                />
              </div>
              <div className="bg-emerald-500/10 backdrop-blur-md px-6 py-3 rounded-2xl border border-emerald-500/30">
                <span className="text-emerald-400 font-bold text-lg tracking-wide uppercase">Delivered</span>
              </div>
            </motion.div>
          )}

          {/* STEP: UNAVAILABLE / FAILED */}
          {(currentStep === 'unavailable' || currentStep === 'failed') && (
            <motion.div
              key="failed"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4"
            >
              <div className="w-20 h-20 bg-rose-500/20 rounded-2xl border border-rose-500/50 flex items-center justify-center">
                <AlertTriangle className="w-10 h-10 text-rose-400" />
              </div>
              <div className="bg-rose-500/10 backdrop-blur-md px-4 py-2 rounded-xl border border-rose-500/30">
                <span className="text-rose-400 font-bold text-sm tracking-wide">
                  {currentStep === 'unavailable' ? 'CUSTOMER UNAVAILABLE' : 'DELIVERY FAILED'}
                </span>
              </div>
            </motion.div>
          )}

          {/* STEP: RESCHEDULE */}
          {currentStep === 'reschedule' && (
            <motion.div
              key="reschedule"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4"
            >
              <motion.div 
                animate={{ rotate: 360 }}
                transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                className="w-20 h-20 bg-amber-500/20 rounded-full border border-amber-500/50 flex items-center justify-center"
              >
                <RotateCcw className="w-8 h-8 text-amber-400" />
              </motion.div>
              <div className="bg-amber-500/10 backdrop-blur-md px-4 py-2 rounded-xl border border-amber-500/30">
                <span className="text-amber-400 font-bold text-sm tracking-wide">RESCHEDULED</span>
              </div>
            </motion.div>
          )}

          {/* STEP: RETURN */}
          {currentStep === 'return' && (
            <motion.div
              key="return"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4"
            >
              <div className="w-20 h-20 bg-purple-500/20 rounded-2xl border border-purple-500/50 flex items-center justify-center">
                <motion.div animate={{ rotateY: 180 }} transition={{ duration: 1 }}>
                  <Truck className="w-10 h-10 text-purple-400" />
                </motion.div>
              </div>
              <div className="bg-purple-500/10 backdrop-blur-md px-4 py-2 rounded-xl border border-purple-500/30">
                <span className="text-purple-400 font-bold text-sm tracking-wide">RETURN MANAGED</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
