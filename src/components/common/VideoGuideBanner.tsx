import React from 'react';
import { PlayCircle, ArrowLeft } from 'lucide-react';

interface VideoGuideBannerProps {
  onClick: () => void;
  variant?: 'app' | 'landing';
  className?: string;
}

/**
 * Banner that leads to the video guide (/videos).
 * `app` is the dark card used inside the dashboard, `landing` is the wider
 * version for the public home page (sits on the dark hero background).
 */
export const VideoGuideBanner: React.FC<VideoGuideBannerProps> = ({
  onClick,
  variant = 'app',
  className = '',
}) => {
  const isLanding = variant === 'landing';

  return (
    <button
      id={isLanding ? 'landing-video-guide-btn' : 'dash-video-guide-btn'}
      onClick={onClick}
      className={`group relative w-full overflow-hidden rounded-2xl border text-start transition-all duration-200 cursor-pointer ${
        isLanding
          ? 'border-white/15 bg-gradient-to-l from-slate-900/90 via-blue-950/80 to-slate-900/90 backdrop-blur-xl shadow-2xl hover:border-white/30 hover:-translate-y-0.5 p-4 sm:p-6'
          : 'border-slate-800 bg-gradient-to-l from-slate-900 via-slate-800 to-blue-900 shadow-md hover:shadow-xl hover:-translate-y-0.5 p-4 sm:p-5'
      } ${className}`}
    >
      <span className="absolute -top-10 -start-6 w-40 h-40 rounded-full bg-blue-500/20 blur-3xl" />
      <span className="relative z-10 flex items-center gap-3 sm:gap-4">
        <span className="shrink-0 w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center group-hover:bg-white/20 transition-colors">
          <PlayCircle className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className={`font-black text-white ${isLanding ? 'text-base sm:text-lg' : 'text-sm sm:text-base'}`}>
              شرح ديليكسا بالفيديو
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-emerald-400/15 border border-emerald-300/30 text-[10px] font-bold text-emerald-200">
              ٧ حلقات · ~٩ دقائق
            </span>
          </span>
          <span className={`block text-slate-300 font-medium mt-0.5 ${isLanding ? 'text-xs sm:text-sm' : 'text-[11px] sm:text-xs'}`}>
            سلسلة قصيرة تشرح المنصة من إنشاء الحساب لحد المرتجعات — على بيانات حقيقية.
          </span>
        </span>
        <span className="shrink-0 hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-white/90 group-hover:text-white">
          <span>اتفرج</span>
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
        </span>
      </span>
    </button>
  );
};
