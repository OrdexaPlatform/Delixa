import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock, PlayCircle, Sparkles, CheckCircle2 } from 'lucide-react';
import { TUTORIAL_EPISODES } from '../../data/tutorialVideos';
import { trackVideoPlay } from '../../lib/tracking';

interface TutorialVideosPageProps {
  navigate: (path: string) => void;
  publicView?: boolean;
}

export const TutorialVideosPage: React.FC<TutorialVideosPageProps> = ({ navigate, publicView = false }) => {
  const [activeId, setActiveId] = useState<number>(TUTORIAL_EPISODES[0]?.id ?? 1);
  const playerRef = useRef<HTMLVideoElement | null>(null);
  const active = TUTORIAL_EPISODES.find((e) => e.id === activeId) || TUTORIAL_EPISODES[0];

  // Record one play per episode play event, straight from the media element.
  useEffect(() => {
    const el = playerRef.current;
    if (!el || !active) return;
    const onPlay = () => trackVideoPlay(active.slug);
    el.addEventListener('play', onPlay);
    return () => el.removeEventListener('play', onPlay);
  }, [activeId, active?.slug]);

  return (
    <div className={`${publicView ? 'min-h-screen bg-slate-50 py-6 px-4 sm:px-6' : ''}`} dir="rtl">
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-blue-900 p-6 sm:p-8 text-white shadow-lg">
        <div className="absolute -top-16 -start-10 w-56 h-56 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="absolute -bottom-20 -end-10 w-56 h-56 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative z-10">
          <button
            onClick={() => navigate(publicView ? '/' : '/dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-white transition-colors mb-4 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>{publicView ? 'العودة للصفحة الرئيسية' : 'العودة للوحة التحكم'}</span>
          </button>
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              <span>سلسلة الشرح الرسمية</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">شرح ديليكسا بالفيديو</h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-300 font-medium max-w-2xl leading-relaxed">
            سبع حلقات قصيرة تشرح المنصة من أول إنشاء الحساب لحد المرتجعات، خطوة بخطوة على بيانات حقيقية.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-200">
            <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">٧ حلقات</span>
            <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">~٩ دقائق إجمالي</span>
            <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">صوت وتعليق عربي</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Player */}
        <div className="lg:col-span-2 space-y-3">
          <div className="rounded-2xl overflow-hidden border border-slate-200 bg-black shadow-sm">
            <video
              key={active.id}
              id="tutorial-player"
              src={active.url}
              controls
              ref={playerRef}
              playsInline
              preload="metadata"
              className="w-full aspect-video bg-black"
            />
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-sm sm:text-base font-black text-slate-900">
                الحلقة {active.id}: {active.title}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-600">
                <Clock className="w-3 h-3" />
                <span>{active.duration}</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1.5 leading-relaxed">{active.summary}</p>
          </div>
        </div>

        {/* Episode list */}
        <div className="space-y-2">
          {TUTORIAL_EPISODES.map((ep) => {
            const isActive = ep.id === active.id;
            return (
              <button
                key={ep.id}
                onClick={() => setActiveId(ep.id)}
                className={`w-full text-start rounded-2xl border p-3 transition-all cursor-pointer flex items-start gap-3 ${
                  isActive
                    ? 'border-blue-300 bg-blue-50/70 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`shrink-0 w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black ${
                    isActive ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {ep.id}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-slate-900 truncate">{ep.title}</span>
                    {isActive && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                  </span>
                  <span className="mt-1 flex items-center gap-2 text-[10px] font-bold text-slate-500">
                    <PlayCircle className="w-3 h-3" />
                    <span>{ep.duration}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
    </div>
  );
};
