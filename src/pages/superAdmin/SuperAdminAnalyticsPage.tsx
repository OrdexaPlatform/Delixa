import React, { useEffect, useState } from 'react';
import { Users, Eye, TrendingUp, RefreshCw, Loader2, Film, BarChart3 } from 'lucide-react';
import { useSuperAdmin } from '../../contexts/SuperAdminContext';
import { safeFetchJson } from '../../utils/apiClient';
import { TUTORIAL_EPISODES } from '../../data/tutorialVideos';

interface SuperAdminAnalyticsPageProps {
  onNavigate: (path: string) => void;
}

type RangeKey = 'today' | 'week' | 'month' | 'all';

const RANGE_LABELS: Record<RangeKey, string> = {
  today: 'النهاردة',
  week: 'آخر ٧ أيام',
  month: 'آخر ٣٠ يوم',
  all: 'كل الوقت',
};

/**
 * Analytics: real numbers only.
 *
 * Unique visitors = distinct device ids stored in page_views, so one device
 * counts once however many pages it opens. Views = every stored page view.
 * Average = views ÷ unique visitors. Video plays come from video_views, one row
 * per play, so a paused-and-resumed episode is not counted twice by accident
 * (only the play event is recorded). Nothing here is estimated.
 */
export const SuperAdminAnalyticsPage: React.FC<SuperAdminAnalyticsPageProps> = ({ onNavigate: _onNavigate }) => {
  const { token } = useSuperAdmin();
  const [range, setRange] = useState<RangeKey>('today');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError(null);
    try {
      const { ok, data: json } = await safeFetchJson<any>(`/api/super-admin/analytics/traffic?range=${range}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (ok && json?.success) setData(json);
      else setError(json?.error || 'تعذر تحميل الأرقام');
    } catch {
      setError('تعذر تحميل الأرقام');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    load();
  }, [range, token]);

  const episodes = TUTORIAL_EPISODES.length;
  const videosBySlug = new Map<string, any>((data?.videos || []).map((v: any) => [v.slug, v]));
  const totalPlays = Number(data?.totalVideoPlays || 0);

  return (
    <div className="space-y-5 pb-12" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600" /> التحليلات
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            كل رقم هنا محسوب من صفوف مسجلة فعلًا. لو مفيش زيارات في الفترة المختارة الرقم يظهر صفر.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as RangeKey)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700"
          >
            {(Object.keys(RANGE_LABELS) as RangeKey[]).map((key) => (
              <option key={key} value={key}>{RANGE_LABELS[key]}</option>
            ))}
          </select>
          <button
            onClick={() => load(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> تحديث
          </button>
        </div>
      </div>

      {error && <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl p-3">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5"><Users className="w-4 h-4" /> عدد الزوار الفريدين</span>
          <div className="mt-2 text-3xl font-black text-slate-900">
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : Number(data?.uniqueVisitors || 0).toLocaleString('en-US')}
          </div>
          <span className="text-[11px] text-slate-500">أجهزة مختلفة — الجهاز اللي يزور ١٠ مرات يتحسب واحد</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5"><Eye className="w-4 h-4" /> المشاهدات</span>
          <div className="mt-2 text-3xl font-black text-blue-600">
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : Number(data?.totalViews || 0).toLocaleString('en-US')}
          </div>
          <span className="text-[11px] text-slate-500">إجمالي الصفحات المفتوحة في {RANGE_LABELS[range]}</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5"><TrendingUp className="w-4 h-4" /> متوسط المشاهدات لكل زائر</span>
          <div className="mt-2 text-3xl font-black text-emerald-600">
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : Number(data?.avgViewsPerVisitor || 0).toFixed(2)}
          </div>
          <span className="text-[11px] text-slate-500">المشاهدات ÷ الزوار الفريدين</span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-violet-600" />
            <h2 className="text-sm font-black text-slate-900">الفيديوهات</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">{episodes} حلقة على المنصة</span>
            <span className="px-2.5 py-1 rounded-lg bg-violet-50 text-violet-700">{totalPlays.toLocaleString('en-US')} تشغيل في {RANGE_LABELS[range]}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600">
                <th className="text-right font-bold px-4 py-2.5">الحلقة</th>
                <th className="text-center font-bold px-3 py-2.5">مشاهدات الفترة</th>
                <th className="text-center font-bold px-3 py-2.5">زوار مختلفين</th>
                <th className="text-center font-bold px-3 py-2.5">النهاردة</th>
                <th className="text-center font-bold px-3 py-2.5">٧ أيام</th>
                <th className="text-center font-bold px-3 py-2.5">٣٠ يوم</th>
              </tr>
            </thead>
            <tbody>
              {TUTORIAL_EPISODES.map((ep) => {
                const row = videosBySlug.get(ep.slug);
                return (
                  <tr key={ep.slug} className="border-t border-slate-100">
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-slate-900">{ep.id}. {ep.title}</span>
                      <span className="block text-[10px] text-slate-400 font-mono" dir="ltr">{ep.slug}</span>
                    </td>
                    <td className="text-center px-3 py-2.5 font-bold text-slate-900">{Number(row?.views || 0).toLocaleString('en-US')}</td>
                    <td className="text-center px-3 py-2.5 text-slate-700">{Number(row?.uniqueViewers || 0).toLocaleString('en-US')}</td>
                    <td className="text-center px-3 py-2.5 text-slate-700">{Number(row?.today || 0).toLocaleString('en-US')}</td>
                    <td className="text-center px-3 py-2.5 text-slate-700">{Number(row?.week || 0).toLocaleString('en-US')}</td>
                    <td className="text-center px-3 py-2.5 text-slate-700">{Number(row?.month || 0).toLocaleString('en-US')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 text-[11px] text-slate-500 border-t border-slate-100">
          كل تشغيل بيتسجل مرة واحدة عند بدء الفيديو، مربوط بمعرّف الجهاز ووقت التشغيل.
        </div>
      </div>

      {(data?.topPages?.length || 0) > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <h2 className="text-sm font-black text-slate-900 mb-3">أكثر الصفحات زيارة</h2>
          <div className="space-y-1.5">
            {data.topPages.map((p: any) => (
              <div key={p.path} className="flex items-center justify-between text-xs">
                <span className="font-mono text-slate-600" dir="ltr">{p.path}</span>
                <span className="font-bold text-slate-900">{Number(p.count).toLocaleString('en-US')}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
