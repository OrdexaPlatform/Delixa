import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { orderOutcomeSplit, codCollectionPct } from '../../lib/money.mjs';
import { eventTypeLabelAr } from '../../lib/labels.mjs';
import { useLanguage } from '../../contexts/LanguageContext';
import { db } from '../../lib/db';
import { supabase } from '../../lib/supabase';
import { VideoGuideBanner } from '../../components/common/VideoGuideBanner';
import {
  Store,
  Users,
  Package,
  UserCheck,
  Shield,
  Plus,
  ArrowRight,
  ArrowLeft,
  Truck,
  RotateCcw,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  DollarSign,
  TrendingUp,
  BarChart3,
  ExternalLink,
  MessageCircle,
  Sparkles,
  Filter,
  CheckCheck,
  CalendarClock,
  XCircle,
  History,
  Coins,
  Banknote
} from 'lucide-react';
import { Order, Merchant, Courier, OrderEvent } from '../../types';

interface AdminDashboardPageProps {
  navigate: (path: string) => void;
}


// initials: first letter of the first two words ("Customer A" -> "CA"), never a cut word like "Cu"
function initialsOf(name: string): string {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'ش';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ navigate }) => {
  const { session } = useAuth();
  const { t, isRTL } = useLanguage();
  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  const [metrics, setMetrics] = useState<Awaited<ReturnType<typeof db.getAdminMetrics>> | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [couriersList, setCouriersList] = useState<Courier[]>([]);
  const [merchantsList, setMerchantsList] = useState<Merchant[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadedRef = useRef(false);

  const loadData = async () => {
    if (!session?.company?.id) return;
    const companyId = session.company.id;

    try {
      // Fetch real metrics from DB
      const [dbMetrics, orders, couriers, merchants] = await Promise.all([
        db.getAdminMetrics(companyId),
        db.getOrders(companyId),
        db.getCouriers(companyId),
        db.getMerchants(companyId),
      ]);

      if (dbMetrics) {
        setMetrics(dbMetrics);
      }
      if (Array.isArray(orders)) {
        setRecentOrders(orders.slice(0, 6));
      }
      if (Array.isArray(couriers)) {
        setCouriersList(couriers);
      }
      if (Array.isArray(merchants)) {
        setMerchantsList(merchants);
      }
      loadedRef.current = true;
      setLoadFailed(false);
    } catch (err) {
      console.error('Error loading admin dashboard metrics:', err);
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    // A stored session whose token has expired leaves this page spinning forever,
    // so stop waiting and send the user to the login screen instead.
    const guard = window.setTimeout(async () => {
      if (loadedRef.current) return;
      const { data } = await supabase.auth.getSession();
      if (!data?.session) {
        navigate('/login/admin');
      } else {
        setLoadFailed(true);
      }
    }, 12000);

    loadData();

    const handleSync = () => {
      loadData();
    };

    window.addEventListener('delixa-realtime-order-sync', handleSync);
    window.addEventListener('storage', handleSync);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('delixa_orders_channel');
      channel.onmessage = () => loadData();
    } catch {
      // BroadcastChannel unsupported fallback
    }

    return () => {
      window.clearTimeout(guard);
      window.removeEventListener('delixa-realtime-order-sync', handleSync);
      window.removeEventListener('storage', handleSync);
      if (channel) {
        channel.close();
      }
    };
  }, [session]);

  if (!session) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-xl animate-spin" />
          <p className="text-sm font-semibold text-slate-600">جاري تحميل لوحة التحكم...</p>
        </div>
      </div>
    );
  }

  if (!metrics) {
    if (loadFailed) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center" dir="rtl">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center max-w-sm space-y-3">
            <p className="text-sm font-bold text-slate-900">تعذر تحميل بيانات لوحة التحكم</p>
            <p className="text-xs text-slate-500 leading-relaxed">
              ممكن تكون الجلسة انتهت. سجّل الدخول تاني أو جرّب إعادة التحميل.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button className="btn" onClick={() => window.location.reload()}>إعادة المحاولة</button>
              <button className="btn primary" onClick={() => navigate('/login/admin')}>تسجيل الدخول</button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-xl animate-spin" />
          <p className="text-sm font-semibold text-slate-600">جاري تحميل لوحة التحكم...</p>
        </div>
      </div>
    );
  }

  const formatRelativeTime = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const date = new Date(isoString);
      if (isNaN(date.getTime())) return '';
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

      if (diffMins < 1) return isRTL ? 'الآن' : 'Just now';
      if (diffMins < 60) return isRTL ? `منذ ${diffMins} د` : `${diffMins}m ago`;
      if (diffHours < 24) return isRTL ? `منذ ${diffHours} س` : `${diffHours}h ago`;
      return date.toLocaleDateString(isRTL ? 'ar-EG' : 'en-US', { month: 'short', day: 'numeric' });
    } catch {
      return '';
    }
  };

  const today = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const money = (v: any) => Math.round(Number(v) || 0).toLocaleString('en-US');

  // Collectable COD = everything that can still be collected (delivered + in progress).
  // Cancelled / failed orders can never be collected, so they never sit in the target.
  const codTarget = Number(metrics.monthCodTarget ?? metrics.collectableCodAmount ?? metrics.totalCodAmount ?? 0);
  const codCollected = Number(metrics.monthCodCollected ?? metrics.deliveredCodAmount ?? metrics.totalCodDelivered ?? 0);
  const codPercent = codCollectionPct(codCollected, codTarget);

  const deliveredCount = Number(metrics.deliveredOrders ?? 0);
  const failedCount = Number(metrics.failedOrders ?? 0);
  const cancelledCount = Number(metrics.cancelledOrders ?? 0);
  const returnsCount = Number(metrics.totalReturns ?? 0);
  // Returns are not orders: they never enter the order split.
  const split = orderOutcomeSplit({
    totalOrders: Number(metrics.totalOrders ?? 0),
    delivered: deliveredCount,
    failed: failedCount,
    cancelled: cancelledCount,
  });
  const totalCount = Math.max(1, split.total);
  const inProgressCount = split.inProgress;
  const pct = (n: number) => Math.round((n / totalCount) * 100);
  const donutGradient = `conic-gradient(#6D4AFF 0 ${pct(deliveredCount)}%, #22C55E ${pct(deliveredCount)}% ${pct(deliveredCount) + pct(failedCount)}%, #F59E0B ${pct(deliveredCount) + pct(failedCount)}% ${pct(deliveredCount) + pct(failedCount) + pct(returnsCount)}%, #E7E2F5 ${pct(deliveredCount) + pct(failedCount) + pct(returnsCount)}% 100%)`;

  const orderStatusLabel = (status?: string) => {
    switch (status) {
      case 'delivered': return 'تم التسليم';
      case 'in_transit': case 'out_for_delivery': return 'في الطريق';
      case 'pending': return 'جديدة';
      case 'assigned': return 'مُسندة';
      case 'picked_up': return 'تم الاستلام';
      case 'cancelled': return 'ملغاة';
      case 'failed': return 'متعثرة';
      case 'returned': case 'return': return 'مرتجعة';
      default: return status || 'جديدة';
    }
  };
  const orderChipStyle = (status?: string): React.CSSProperties => {
    switch (status) {
      case 'delivered': return { background: '#ECFDF5', color: '#047857' };
      case 'failed': return { background: '#FEE2E2', color: '#B91C1C' };
      case 'returned': case 'return': return { background: '#FEF3C7', color: '#92400E' };
      default: return { background: '#EEF2FF', color: '#4338CA' };
    }
  };

  return (
    <div className="space-y-4 pb-12">

      {/* Direction 3 header: gradient hero, tiles, donut + wallet, recent list */}
      <div className="d3-hero">
        <div className="t">تحصيلات الشهر — {(session.company as any).name}</div>
        <div className="v num">
          {money(metrics.monthCodCollected ?? metrics.deliveredCodAmount ?? metrics.totalCodDelivered ?? 0)}<small>{t.currency}</small>
        </div>
        <div className="m">
          <span>مستهدف <b className="num">{money(metrics.monthCodTarget ?? metrics.collectableCodAmount ?? metrics.totalCodAmount ?? 0)}</b> {t.currency}</span>
          <span>متبقي <b className="num">{money(Math.max(0, Number(metrics.monthCodTarget ?? metrics.collectableCodAmount ?? metrics.totalCodAmount ?? 0) - Number(metrics.monthCodCollected ?? metrics.deliveredCodAmount ?? metrics.totalCodDelivered ?? 0)))}</b></span>
          <span>{codPercent}% من المستهدف</span>
        </div>
        <div className="bar"><i style={{ width: `${codPercent}%` }} /></div>
      </div>

      <div className="d3-tiles">
        <div className="d3-tile"><span>شحنات الشهر</span><b className="num">{money(metrics.monthOrdersCount ?? metrics.totalOrders ?? 0)}</b><i>{money(metrics.deliveredOrders ?? 0)} مسلّمة</i></div>
        <div className="d3-tile"><span>نسبة التسليم</span><b className="num">{metrics.deliverySuccessRate === null || metrics.deliverySuccessRate === undefined ? '—' : `${money(metrics.deliverySuccessRate)}%`}</b><i>من إجمالي الشحنات</i></div>
        <div className="d3-tile"><span>مع المناديب</span><b className="num">{money(metrics.outstandingCourierCollections ?? metrics.outstandingCollections ?? 0)}</b><i>{money(metrics.couriersWithOutstandingCount ?? 0)} مندوب</i></div>
        <div className="d3-tile"><span>مرتجعات</span><b className="num">{money(metrics.totalReturns ?? 0)}</b><i>{money(metrics.activeReturns ?? 0)} معلقة</i></div>
      </div>

      <div className="d3-two">
        <div className="d3-card">
          <h3>نتيجة الشحنات</h3>
          <div className="d3-donut">
            <div className="d3-ring" style={{ background: donutGradient }}>
              <i className="num">{pct(deliveredCount)}%</i>
            </div>
            <div className="d3-lg">
              <div className="lg-cell"><em style={{ background: '#6D4AFF' }} /><span>تم التسليم</span><b className="num">{money(metrics.deliveredOrders ?? 0)}</b><i className="num">{pct(deliveredCount)}%</i></div>
              <div className="lg-cell"><em style={{ background: '#22C55E' }} /><span>متعثرة</span><b className="num">{money(metrics.failedOrders ?? 0)}</b><i className="num">{pct(failedCount)}%</i></div>
              <div className="lg-cell"><em style={{ background: '#F59E0B' }} /><span>مرتجعة</span><b className="num">{money(metrics.totalReturns ?? 0)}</b><i className="num">طلب إرجاع</i></div>
              <div className="lg-cell"><em style={{ background: '#E7E2F5' }} /><span>قيد التنفيذ</span><b className="num">{money(inProgressCount)}</b><i className="num">{pct(inProgressCount)}%</i></div>
            </div>
          </div>
        </div>

        <div className="d3-wallet">
          <div className="cap">الاشتراك والمحفظة</div>
          <div className="v num">{(session.company as any).plan_name || 'باقة غير محددة'}</div>
          <div className="row">ينتهي في <b className="num">{session.company.subscription_end_date ? new Date(session.company.subscription_end_date).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</b></div>
          <div className="row">كود الحساب <b className="num">{(session.company as any).account_code || '—'}</b></div>
          <button onClick={() => navigate('/subscription')}>تجديد أو ترقية الاشتراك</button>
        </div>
      </div>

      <div className="d3-card d3-list" style={{ marginTop: 12 }}>
        <h3>آخر الشحنات</h3>
        {recentOrders.slice(0, 4).map((o: any) => (
          <div className="it" key={o.id}>
            <div className="sq">{initialsOf(o.merchant_name || o.customer_name || 'شحنة')}</div>
            <div style={{ minWidth: 0, flex: "1 1 auto", overflow: "hidden" }}>
              <b>{o.merchant_name || o.customer_name || 'شحنة'} · #{String(o.order_number || o.id).slice(0, 6)}</b>
              <s className="num">{o.customer_phone || ''} · {o.courier_name || 'بدون مندوب'}</s>
            </div>
            <span className="d3-chip" style={orderChipStyle(o.status)}>{orderStatusLabel(o.status)}</span>
            <div className="amt num">{money(o.cod_amount ?? o.total_amount ?? 0)}</div>
          </div>
        ))}
        {recentOrders.length === 0 && <div className="text-[11.5px] text-slate-500 py-3">مفيش شحنات مسجلة بعد.</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button className="btn" onClick={() => navigate('/orders')}>كل الشحنات</button>
          <button className="btn primary" onClick={() => navigate('/orders')}>+ شحنة جديدة</button>
        </div>
      </div>

      {/* 3. Today's Delivery Operational Breakdown (Card Grid) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>ملخص عمليات توصيل اليوم ({new Date().toLocaleDateString(isRTL ? 'ar-EG' : 'en-US', { weekday: 'long', month: 'short', day: 'numeric' })})</span>
            </h2>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              متابعة فورية ومباشرة لحركة التوزيع وتأكيدات العملاء لليوم الحالي
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-3 py-1 bg-blue-50 text-blue-800 rounded-xl border border-blue-200">
              مجدولة اليوم: {metrics.todayOverview?.totalScheduledToday ?? 0} شحنة
            </span>
            <button
              onClick={() => navigate('/orders')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>عرض في الشحنات</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 5 Today KPI Mini-Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col">
            <span className="text-[11px] font-semibold text-slate-500 font-medium">إجمالي شحنات اليوم</span>
            <span className="text-2xl font-black text-slate-900 mt-1">
              {metrics.todayOverview?.totalScheduledToday ?? 0}
            </span>
            <span className="text-[10px] text-slate-400 mt-1">مدرجة في جدول اليوم</span>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-col">
            <span className="text-[11px] font-semibold text-blue-700">مع المناديب الآن</span>
            <span className="text-2xl font-black text-blue-800 mt-1">
              {metrics.todayOverview?.outForDeliveryToday ?? 0}
            </span>
            <span className="text-[10px] text-blue-600 mt-1">قيد التوصيل في الطريق</span>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col">
            <span className="text-[11px] font-semibold text-emerald-700">مسلّمة اليوم</span>
            <span className="text-2xl font-black text-emerald-800 mt-1">
              {metrics.todayOverview?.deliveredToday ?? 0}
            </span>
            <span className="text-[10px] text-emerald-600 mt-1">
              نسبة الإنجاز: {metrics.todayOverview?.successRateToday === null || metrics.todayOverview?.successRateToday === undefined ? '—' : `${metrics.todayOverview.successRateToday}%`}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 flex flex-col">
            <span className="text-[11px] font-semibold text-rose-700">تعثر تسليمها اليوم</span>
            <span className="text-2xl font-black text-rose-800 mt-1">
              {metrics.todayOverview?.failedToday ?? 0}
            </span>
            <span className="text-[10px] text-rose-600 mt-1">تحتاج متابعة وتوجيه</span>
          </div>

          <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 flex flex-col">
            <span className="text-[11px] font-semibold text-teal-700">أكدها العميل اليوم</span>
            <span className="text-2xl font-black text-teal-800 mt-1">
              {metrics.todayOverview?.confirmedToday ?? 0}
            </span>
            <span className="text-[10px] text-teal-600 mt-1">جاهزة ومؤكدة للاستلام</span>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col">
            <span className="text-[11px] font-semibold text-amber-700">تأجيل مطلوب من العميل</span>
            <span className="text-2xl font-black text-amber-800 mt-1">
              {metrics.todayOverview?.rescheduledToday ?? 0}
            </span>
            <span className="text-[10px] text-amber-600 mt-1">طلبوا موعداً لاحقاً</span>
          </div>

        </div>
      </div>

      {/* 4. Two-Column Row: Courier Performance Table & Top Merchants */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Couriers Performance Board (2 columns wide) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-600" />
                <span>أداء المناديب اليوم وإجمالي التحصيلات</span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                توزيع الشحنات، نسب الإنجاز والمبالغ المحصلة لكل مندوب
              </p>
            </div>
            <button
              onClick={() => navigate('/couriers')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>إدارة المناديب</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          {(metrics.courierPerformance || []).length === 0 ? (
            <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl bg-slate-50">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-500 font-medium font-semibold">{t.noCouriersFound}</p>
              <button
                onClick={() => navigate('/couriers')}
                className="mt-3 px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 transition-colors"
              >
                {t.addCourierButton}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full min-w-[440px] text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 text-[11px] font-bold">
                    <th className="pb-3 text-start">المندوب</th>
                    <th className="pb-3 text-center">المسندة</th>
                    <th className="pb-3 text-center">المسلمة</th>
                    <th className="pb-3 text-center">المتعثرة</th>
                    <th className="pb-3 text-center">نسبة النجاح</th>
                    <th className="pb-3 text-end">التحصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(metrics.courierPerformance || []).map(cp => (
                    <tr key={cp.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{cp.name}</span>
                          <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1 py-0.2 rounded border border-slate-200">
                            {cp.employeeId}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">{cp.phone}</span>
                      </td>
                      <td className="py-3 text-center font-bold text-slate-700">
                        {cp.assignedCount ?? cp.assignedOrders ?? 0}
                      </td>
                      <td className="py-3 text-center font-bold text-emerald-600">
                        {cp.deliveredCount ?? cp.deliveredOrders ?? 0}
                      </td>
                      <td className="py-3 text-center font-bold text-rose-600">
                        {cp.failedCount ?? cp.failedOrders ?? 0}
                      </td>
                      <td className="py-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-xl text-[10px] font-bold ${
                            (cp.successRate ?? 0) >= 80
                              ? 'bg-emerald-100 text-emerald-800'
                              : (cp.successRate ?? 0) >= 50
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {cp.successRate ?? 0}%
                        </span>
                      </td>
                      <td className="py-3 text-end font-bold text-slate-900 font-mono">
                        {Number(cp.collectedCod ?? cp.totalCod ?? 0).toLocaleString()} {t.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Top Merchant Partners (1 column wide) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Store className="w-4 h-4 text-blue-600" />
                <span>أعلى المتاجر شحناً</span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                أداء التجار وحجم الشحنات
              </p>
            </div>
            <button
              onClick={() => navigate('/merchants')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>المتاجر</span>
              <ArrowIcon className="w-3 h-3" />
            </button>
          </div>

          {(metrics.merchantPerformance || []).length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              لا توجد متاجر نشطة بعد
            </div>
          ) : (
            <div className="space-y-3">
              {(metrics.merchantPerformance || []).slice(0, 5).map(mp => (
                <div
                  key={mp.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs hover:bg-slate-100/70 transition-colors"
                >
                  <div className="min-w-0 flex-1 me-2">
                    <h4 className="font-bold text-slate-900 truncate">{mp.name}</h4>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500 font-medium mt-0.5">
                      <span>{mp.totalOrders ?? 0} شحنة</span>
                      <span>•</span>
                      <span className="text-emerald-600 font-semibold">{mp.deliveredOrders ?? 0} مسلّمة</span>
                    </div>
                  </div>

                  <div className="text-end shrink-0">
                    <span className="font-bold text-slate-900 block font-mono text-[11px]">
                      {Number(mp.totalCod ?? 0).toLocaleString()} {t.currency}
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200 inline-block mt-0.5">
                      {mp.successRate ?? (mp.totalOrders ? Math.round(((mp.deliveredOrders || 0) / mp.totalOrders) * 100) : 0)}% نجاح
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* 5. Recent Activity Log Feed & Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Recent Orders Table (2 cols) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-600" />
                <span>أحدث الشحنات المسجلة</span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                شحنات الشركة والربط المباشر مع المناديب والتجار
              </p>
            </div>
            <button
              onClick={() => navigate('/orders')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>عرض جميع الشحنات</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentOrders.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl bg-slate-50">
              <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-500 font-medium font-semibold">{t.noOrdersFound}</p>
              <button
                onClick={() => navigate('/orders')}
                className="mt-3 px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 transition-colors"
              >
                {t.createOrderButton}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full min-w-[440px] text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 text-[11px] font-bold">
                    <th className="pb-3 text-start">{t.orderNumber}</th>
                    <th className="pb-3 text-start">{t.customerName}</th>
                    <th className="pb-3 text-start hidden xl:table-cell">{t.assignedCourier}</th>
                    <th className="pb-3 text-start">{t.codAmount}</th>
                    <th className="pb-3 text-start">{t.orderStatus}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentOrders.map(order => {
                    const assigned = couriersList.find(c => c.id === order.courier_id);
                    return (
                      <tr key={order.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 font-mono font-bold text-blue-700">
                          #{order.order_number}
                        </td>
                        <td className="py-3 font-semibold text-slate-900">
                          <div>{order.customer_name}</div>
                          <span className="text-[10px] text-slate-400 font-mono">{order.customer_phone}</span>
                        </td>
                        <td className="py-3 text-slate-600 hidden xl:table-cell">
                          {assigned ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                              <Truck className="w-3 h-3" />
                              {assigned.full_name}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">
                              {t.unassigned}
                            </span>
                          )}
                        </td>
                        <td className="py-3 font-bold text-slate-900 font-mono">
                          {Number(order.cod_amount).toLocaleString()} {t.currency}
                        </td>
                        <td className="py-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-xl text-[10px] font-bold ${
                              order.status === 'delivered'
                                ? 'bg-emerald-100 text-emerald-800'
                                : order.status === 'out_for_delivery'
                                ? 'bg-blue-100 text-blue-800'
                                : order.status === 'failed'
                                ? 'bg-rose-100 text-rose-800'
                                : order.status === 'assigned'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {orderStatusLabel(order.status)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Live Activity Stream (1 col) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600" />
                <span>سجل النشاطات والأحداث</span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                تحديثات العمليات وسجل التدقيق الفوري
              </p>
            </div>
            <button
              onClick={() => navigate('/activity')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>السجل الكامل</span>
              <ArrowIcon className="w-3 h-3" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto max-h-[380px]">
            {(metrics.recentActivity || []).length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                لا توجد نشاطات مسجلة حتى الآن
              </div>
            ) : (
              (metrics.recentActivity || []).map(event => (
                <div
                  key={event.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-start space-y-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-slate-900 text-[11px] truncate">
                      {event.actor_name || (event.actor === 'customer' ? 'العميل' : event.actor === 'courier' ? 'المندوب' : 'الإدارة')}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                      {formatRelativeTime(event.created_at || event.timestamp)}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {event.details}
                  </p>

                  <div className="flex items-center gap-1.5 pt-1 text-[10px]">
                    <span className="px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 font-mono">
                      {eventTypeLabelAr(event.event_type)}
                    </span>
                    {event.actor === 'customer' && (
                      <span className="px-1.5 py-0.2 rounded bg-teal-100 text-teal-800 font-semibold">
                        تأكيد العميل
                      </span>
                    )}
                    {event.return_id && (
                      <span className="px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 font-semibold">
                        مرتجع
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-center">
            <button
              onClick={() => navigate('/activity')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 hover:underline"
            >
              <span>فتح سجل النشاطات مع التصفية والبحث</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>

      </div>

    </div>
  );
};
