import React from 'react';

const FAKE_COMPANIES = [
  { name: 'NEXORA', color: '#3B82F6' },
  { name: 'SWIFTGO', color: '#10B981' },
  { name: 'CARGONEST', color: '#F59E0B' },
  { name: 'ROUTEX', color: '#6366F1' },
  { name: 'SHIPORA', color: '#EC4899' },
  { name: 'MOVEZA', color: '#8B5CF6' }
];

export const LogosSection = () => {
  return (
    <div className="py-12 border-y border-white/5 bg-[#0B0F19]/50 overflow-hidden relative">
      <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F19] via-transparent to-[#0B0F19] z-10 pointer-events-none" />
      <div className="max-w-7xl mx-auto px-4 text-center mb-6 z-20 relative">
        <p className="text-sm font-semibold text-white/40 uppercase tracking-widest">
          Illustrative platform metrics & demo companies
        </p>
      </div>
      
      {/* Auto-scrolling logo strip */}
      <div className="flex w-[200%] animate-[slide_30s_linear_infinite]">
        {[...FAKE_COMPANIES, ...FAKE_COMPANIES].map((company, i) => (
          <div key={i} className="flex-1 flex items-center justify-center min-w-[200px]">
            <div className="flex items-center gap-3 grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-all duration-300">
              <div 
                className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-white text-xs"
                style={{ backgroundColor: company.color }}
              >
                {company.name.charAt(0)}
              </div>
              <span className="text-white font-bold text-lg tracking-tight">{company.name}</span>
            </div>
          </div>
        ))}
      </div>
      
      <style>{`
        @keyframes slide {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-\\[slide_30s_linear_infinite\\] {
            animation-duration: 120s;
          }
        }
      `}</style>
    </div>
  );
};
