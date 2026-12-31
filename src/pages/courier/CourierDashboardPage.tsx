import { courierCodTotals } from '../../lib/money.mjs';
import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { useNotifications } from '../../contexts/NotificationContext';
import { PWAInstallButton } from '../../components/common/PWAInstallButton';
import { 
  db, 
  FAILURE_REASONS, 
  FAILURE_REASONS_MAP, 
  getFailureReasonLabel, 
  subscribeOrderUpdates 
} from '../../lib/db';
import { openWhatsAppChat, generateWhatsAppConfirmationMessage } from '../../lib/whatsapp';
import { 
  Order, 
  OrderStatus, 
  DeliveryFailureReason, 
  ReturnRecord, 
  ReturnStatus, 
  CourierCollectionSummary 
} from '../../types';
import { Modal } from '../../components/common/Modal';
import { CourierDateSelector } from '../../components/courier/CourierDateSelector';
import { getTodayDateString, formatArabicFullDate } from '../../utils/dateUtils';
import { 
  Truck, 
  BadgeCheck, 
  MapPin, 
  Phone, 
  CheckCircle2, 
  Clock, 
  PackageCheck, 
  ArrowRight, 
  ArrowLeft,
  DollarSign,
  Building2,
  Calendar,
  AlertTriangle,
  Eye,
  Info,
  Clock3,
  XCircle,
  LogOut,
  ChevronRight,
  MessageSquare,
  Copy,
  CalendarClock,
  Sparkles,
  Store,
  Check,
  Coins,
  Banknote,
  Receipt,
  ShieldCheck,
  RotateCcw,
  Navigation,
  CheckCheck,
  Bell
} from 'lucide-react';
import { governorateLabelAr } from '../../lib/labels.mjs';

interface CourierDashboardPageProps {
  navigate: (path: string) => void;
}

export const CourierDashboardPage: React.FC<CourierDashboardPageProps> = ({ navigate }) => {
  const { session, logout } = useAuth();
  const { isRTL, t } = useLanguage();
  const { showToast } = useToast();
  const { hasPushPermission, requestPushPermission } = useNotifications();
  const ArrowIcon = isRTL ? ArrowLeft : ArrowRight;

  // Selected date state (defaults strictly to today)
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [allCourierOrders, setAllCourierOrders] = useState<Order[]>([]);
  const [courierReturns, setCourierReturns] = useState<ReturnRecord[]>([]);
  const [merchantsMap, setMerchantsMap] = useState<Record<string, string>>({});
  const [collectionSummary, setCollectionSummary] = useState<CourierCollectionSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Filter within selected date
  const [statusFilter, setStatusFilter] = useState<'all' | 'out_for_delivery' | 'delivered' | 'failed' | 'returns'>('all');

  // Action Modals
  const [isStartDeliveryModalOpen, setIsStartDeliveryModalOpen] = useState(false);
  const [isMarkDeliveredModalOpen, setIsMarkDeliveredModalOpen] = useState(false);
  const [isFailureModalOpen, setIsFailureModalOpen] = useState(false);
  const [isReturnActionModalOpen, setIsReturnActionModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [selectedReturn, setSelectedReturn] = useState<ReturnRecord | null>(null);
  const [targetReturnStatus, setTargetReturnStatus] = useState<ReturnStatus>('with_courier');

  // Failure Form State
  const [failureReason, setFailureReason] = useState<DeliveryFailureReason>('customer_unavailable');
  const [failureNote, setFailureNote] = useState('');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // Time of day greeting
  const greetingText = useMemo(() => {
    const hours = new Date().getHours();
    if (hours >= 5 && hours < 12) return 'صباح الخير';
    if (hours >= 12 && hours < 17) return 'مساء الخير';
    return 'مرحبًا';
  }, []);

  const courierName = session?.courier?.full_name || session?.profile?.full_name || 'مندوب التوصيل';

  const loadData = async () => {
    if (!session || !session.courier) return;
    const companyId = session.company.id;
    const courierId = session.courier.id;

    try {
      // 1. Fetch all orders for this courier (Multi-tenant & Role isolated)
      const ordersList = await db.getOrders(companyId, courierId);
      setAllCourierOrders(ordersList);

      // 2. Fetch assigned returns for this courier
      const returnsList = await db.getReturns(companyId, courierId);
      setCourierReturns(returnsList);

      // 3. Merchants map
      const merchants = await db.getMerchants(companyId);
      const mMap: Record<string, string> = {};
      merchants.forEach((m) => {
        mMap[m.id] = m.store_name;
      });
      setMerchantsMap(mMap);

      // 4. Courier collection summary
      const colSummary = await db.getCourierCollectionSummary(companyId, courierId);
      setCollectionSummary(colSummary);
    } catch (err: any) {
      console.error('Error loading courier data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const unsubscribe = subscribeOrderUpdates(() => {
      loadData();
    });

    return () => unsubscribe();
  }, [session]);

  // Calculate shipment counts per date for the DateSelector badges
  const shipmentCountByDate = useMemo(() => {
    const counts: Record<string, number> = {};
    allCourierOrders.forEach((o) => {
      const d = o.delivery_date || o.created_at?.split('T')[0];
      if (d) {
        counts[d] = (counts[d] || 0) + 1;
      }
    });
    return counts;
  }, [allCourierOrders]);

  // Orders specifically for the selected date
  const dayOrders = useMemo(() => {
    return allCourierOrders.filter((o) => {
      const d = o.delivery_date || o.created_at?.split('T')[0];
      return d === selectedDate;
    });
  }, [allCourierOrders, selectedDate]);

  // Returns assigned for this courier (matching selected date or active)
  const dayReturns = useMemo(() => {
    return courierReturns.filter((r) => {
      const rDate = r.created_at?.split('T')[0];
      return rDate === selectedDate || r.status === 'created' || r.status === 'with_courier';
    });
  }, [courierReturns, selectedDate]);

  // Metrics for the selected date
  const dayMetrics = useMemo(() => {
    const total = dayOrders.length;
    const delivered = dayOrders.filter((o) => o.status === 'delivered').length;
    const failed = dayOrders.filter((o) => o.status === 'failed').length;
    const outForDelivery = dayOrders.filter((o) => o.status === 'out_for_delivery').length;
    const remaining = total - delivered - failed;
    const returnsCount = dayReturns.length;

    // Only shipments that still need collecting count as "to collect":
    // cancelled, failed and already-delivered orders stay out of it.
    const codTotals = courierCodTotals(dayOrders);
    const totalCodToCollect = codTotals.toCollect + codTotals.collected;
    const totalCodDelivered = codTotals.collected;

    return {
      total,
      outForDelivery,
      delivered,
      failed,
      remaining: remaining > 0 ? remaining : 0,
      returnsCount,
      totalCodToCollect,
      totalCodDelivered,
    };
  }, [dayOrders, dayReturns]);

  // Sorted and filtered list for display
  const displayedOrders = useMemo(() => {
    // Priority Sorting
    const sorted = [...dayOrders].sort((a, b) => {
      const getPriorityScore = (o: Order) => {
        if (o.status === 'out_for_delivery') return 1;
        if (o.customer_response_status === 'confirmed' && o.status !== 'delivered' && o.status !== 'failed' && o.status !== 'cancelled') return 2;
        if (o.customer_response_status === 'reschedule_requested') return 3;
        if ((!o.customer_response_status || o.customer_response_status === 'pending') && o.status !== 'delivered' && o.status !== 'failed' && o.status !== 'cancelled') return 4;
        if (o.status === 'assigned') return 5;
        if (o.status === 'failed') return 6;
        if (o.status === 'delivered') return 7;
        return 8;
      };

      const scoreA = getPriorityScore(a);
      const scoreB = getPriorityScore(b);
      if (scoreA !== scoreB) return scoreA - scoreB;

      // Secondary: Delivery time window
      const timeA = a.delivery_from || '00:00';
      const timeB = b.delivery_from || '00:00';
      return timeA.localeCompare(timeB);
    });

    if (statusFilter === 'all') return sorted;
    if (statusFilter === 'out_for_delivery') return sorted.filter((o) => o.status === 'out_for_delivery' || o.status === 'assigned');
    if (statusFilter === 'delivered') return sorted.filter((o) => o.status === 'delivered');
    if (statusFilter === 'failed') return sorted.filter((o) => o.status === 'failed');
    return sorted;
  }, [dayOrders, statusFilter]);

  // Check if company has active write access
  const isReadOnly = session?.company?.status === 'suspended';

  // Quick Action Handlers
  const handleStartDelivery = async () => {
    if (!selectedOrder || !session?.courier) return;
    if (isReadOnly) {
      showToast('error', 'الشركة في وضع القراءة فقط', 'يرجى التواصل مع الإدارة لتجديد الاشتراك');
      return;
    }
    setIsSubmittingAction(true);
    try {
      await db.updateOrderStatus(
        session.company.id,
        selectedOrder.id,
        'out_for_delivery',
        {
          courierId: session.courier.id,
          actorName: session.courier.full_name,
          actorRole: 'courier',
          notes: 'المندوب بدأ خط السير للشحنة',
        }
      );
      showToast('success', 'تم بدء خط السير بنجاح', `الشحنة ${selectedOrder.order_number} أصبحت قيد التوصيل`);
      setIsStartDeliveryModalOpen(false);
      setSelectedOrder(null);
      await loadData();
    } catch (err: any) {
      showToast('error', 'فشل بدء التوصيل', err.message || 'حدث خطأ أثناء التحديث');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleMarkDelivered = async () => {
    if (!selectedOrder || !session?.courier) return;
    if (isReadOnly) {
      showToast('error', 'الشركة في وضع القراءة فقط', 'يرجى التواصل مع الإدارة لتجديد الاشتراك');
      return;
    }
    setIsSubmittingAction(true);
    try {
      await db.updateOrderStatus(
        session.company.id,
        selectedOrder.id,
        'delivered',
        {
          courierId: session.courier.id,
          actorName: session.courier.full_name,
          actorRole: 'courier',
          notes: `تم تسليم الشحنة وتحصيل مبلغ ${selectedOrder.cod_amount} ج.م`,
        }
      );
      showToast('success', 'تم تأكيد التسليم بنجاح 🎉', `تم تحصيل مبلغ ${selectedOrder.cod_amount} ج.م من العميل`);
      setIsMarkDeliveredModalOpen(false);
      setSelectedOrder(null);
      await loadData();
    } catch (err: any) {
      showToast('error', 'فشل تأكيد التسليم', err.message || 'حدث خطأ أثناء التحديث');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleMarkFailed = async () => {
    if (!selectedOrder || !session?.courier) return;
    if (isReadOnly) {
      showToast('error', 'الشركة في وضع القراءة فقط', 'يرجى التواصل مع الإدارة لتجديد الاشتراك');
      return;
    }
    setIsSubmittingAction(true);
    try {
      await db.updateOrderStatus(
        session.company.id,
        selectedOrder.id,
        'failed',
        {
          courierId: session.courier.id,
          actorName: session.courier.full_name,
          actorRole: 'courier',
          failureReason: failureReason,
          failureNotes: failureNote,
        }
      );
      showToast('info', 'تم تسجيل تعثر التوصيل', `تم تحديث حالة الشحنة ${selectedOrder.order_number}`);
      setIsFailureModalOpen(false);
      setSelectedOrder(null);
      setFailureNote('');
      await loadData();
    } catch (err: any) {
      showToast('error', 'فشل تسجيل التعثر', err.message || 'حدث خطأ أثناء التحديث');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleUpdateReturnStatus = async () => {
    if (!selectedReturn || !session?.courier) return;
    if (isReadOnly) {
      showToast('error', 'الشركة في وضع القراءة فقط', 'يرجى التواصل مع الإدارة لتجديد الاشتراك');
      return;
    }
    setIsSubmittingAction(true);
    try {
      await db.updateReturnStatus(
        session.company.id,
        selectedReturn.id,
        targetReturnStatus,
        { role: 'courier', name: session.courier.full_name }
      );
      showToast(
        'success',
        'تم تحديث حالة المرتجع بنجاح',
        targetReturnStatus === 'with_courier' ? 'تم استلام المرتجع من العميل' : 'تم تسليم المرتجع للمخزن'
      );
      setIsReturnActionModalOpen(false);
      setSelectedReturn(null);
      await loadData();
    } catch (err: any) {
      showToast('error', 'فشل تحديث المرتجع', err.message || 'حدث خطأ أثناء التحديث');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Render Status Badge for order
  const renderStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'out_for_delivery':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 animate-pulse">
            <Truck className="w-3.5 h-3.5 text-blue-600" />
            <span>قيد التوصيل</span>
          </span>
        );
      case 'delivered':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>تم التسليم</span>
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3.5 h-3.5 text-rose-600" />
            <span>متعثر</span>
          </span>
        );
      case 'assigned':
      case 'pending':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>في الانتظار</span>
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="h-28 bg-slate-200 animate-pulse rounded-2xl" />
        <div className="h-20 bg-slate-200 animate-pulse rounded-2xl" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="h-24 bg-slate-200 animate-pulse rounded-2xl" />
          <div className="h-24 bg-slate-200 animate-pulse rounded-2xl" />
          <div className="h-24 bg-slate-200 animate-pulse rounded-2xl" />
          <div className="h-24 bg-slate-200 animate-pulse rounded-2xl" />
        </div>
        <div className="h-48 bg-slate-200 animate-pulse rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto select-none">

      {/* Install banner: hidden automatically once the app is installed */}
      <div className="[&>button]:mt-0">
        <PWAInstallButton />
      </div>

      {/* 1. Header Greeting & Courier Profile Context */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-3xl p-4 sm:p-6 shadow-md border border-slate-700 relative overflow-hidden">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl sm:text-2xl font-black tracking-tight">
                {greetingText}، {courierName} 👋
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/10 rounded-xl">
                <Building2 className="w-3.5 h-3.5 text-blue-400" />
                <span>{session?.company?.name || 'الشركة'}</span>
              </span>
              {session?.courier?.employee_id && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/10 rounded-xl font-mono">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{session.courier.employee_id}</span>
                </span>
              )}
              {session?.courier?.area && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/10 rounded-xl">
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>{session.courier.area}</span>
                </span>
              )}
            </div>
          </div>

          {/* Quick Order Navigation Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/courier/orders')}
              className="w-full sm:w-auto px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center justify-center gap-2 min-h-[44px] cursor-pointer"
            >
              <PackageCheck className="w-4 h-4" />
              <span>جدول الشحنات</span>
            </button>
          </div>
        </div>
      </div>

      {hasPushPermission === false && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-blue-900">فعّل إشعارات DELIXA</h4>
              <p className="text-xs text-blue-700 mt-0.5">لتصلك الشحنات والتحديثات فوراً على هاتفك.</p>
            </div>
          </div>
          <button
            onClick={requestPushPermission}
            className="w-full sm:w-auto px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs whitespace-nowrap min-h-[40px]"
          >
            تفعيل الإشعارات
          </button>
        </div>
      )}

      {/* 2. Work Day Selector (📅 اختر يوم العمل) */}
      <CourierDateSelector
        selectedDate={selectedDate}
        onSelectDate={(date) => {
          setSelectedDate(date);
          setStatusFilter('all');
        }}
        shipmentCountByDate={shipmentCountByDate}
      />

      {/* 3. Hero Card: "مهام اليوم" (What do I have today?) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
        
        {/* Banner Title & Core Question */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div className="text-xs font-bold text-blue-600 uppercase tracking-wider">
              {selectedDate === getTodayDateString() ? 'مهام اليوم المباشرة' : `مهام ${formatArabicFullDate(selectedDate)}`}
            </div>
            <h2 className="text-lg font-black text-slate-900 mt-0.5">
              ما المطلوب مني اليوم؟
            </h2>
          </div>

          {/* Prompt Summary Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">
            {dayMetrics.remaining === 0 && dayMetrics.total > 0 ? (
              <span className="text-emerald-700 flex items-center gap-1.5">
                <CheckCheck className="w-4 h-4 text-emerald-600" />
                أحسنت! أكملت جميع مهام هذا اليوم 🎉
              </span>
            ) : dayMetrics.total === 0 ? (
              <span className="text-slate-500 font-medium">لا توجد مهام مسندة في هذا التاريخ</span>
            ) : (
              <span className="text-slate-800 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" />
                عليك الآن تنفيذ <strong className="text-blue-600 font-mono font-black">{dayMetrics.remaining}</strong> شحنة
                {dayMetrics.returnsCount > 0 && (
                  <span> و <strong className="text-rose-600 font-mono font-black">{dayMetrics.returnsCount}</strong> مرتجع</span>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Large, Scannable Mobile Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-4">
          
          {/* Total Shipments */}
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 text-center">
            <div className="text-[11px] font-bold text-slate-500 font-medium">إجمالي الشحنات</div>
            <div className="text-2xl font-black font-mono text-slate-900 mt-0.5">{dayMetrics.total}</div>
          </div>

          {/* Out for Delivery */}
          <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-200 text-center">
            <div className="text-[11px] font-bold text-blue-700">قيد التوصيل</div>
            <div className="text-2xl font-black font-mono text-blue-700 mt-0.5">{dayMetrics.outForDelivery}</div>
          </div>

          {/* Delivered */}
          <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-200 text-center">
            <div className="text-[11px] font-bold text-emerald-700">تم التسليم</div>
            <div className="text-2xl font-black font-mono text-emerald-700 mt-0.5">{dayMetrics.delivered}</div>
          </div>

          {/* Failed */}
          <div className="bg-rose-50/70 rounded-xl p-3 border border-rose-200 text-center">
            <div className="text-[11px] font-bold text-rose-700">متعثر</div>
            <div className="text-2xl font-black font-mono text-rose-700 mt-0.5">{dayMetrics.failed}</div>
          </div>

          {/* Remaining */}
          <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-200 text-center">
            <div className="text-[11px] font-bold text-amber-700">المتبقي</div>
            <div className="text-2xl font-black font-mono text-amber-700 mt-0.5">{dayMetrics.remaining}</div>
          </div>

          {/* Returns */}
          <div className="bg-purple-50/70 rounded-xl p-3 border border-purple-200 text-center">
            <div className="text-[11px] font-bold text-purple-700">مرتجعات مسندة</div>
            <div className="text-2xl font-black font-mono text-purple-700 mt-0.5">{dayMetrics.returnsCount}</div>
          </div>

        </div>

        {/* COD Collection Progress Bar */}
        <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-700">التحصيل المالي لهذا اليوم</div>
              <div className="text-xs text-slate-500 font-medium font-medium">المحصل فعليًا من إجمالي المطلوب</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-end">
              <span className="text-sm font-black font-mono text-emerald-700">
                {dayMetrics.totalCodDelivered.toLocaleString()}
              </span>
              <span className="text-xs text-slate-400 font-mono"> / {dayMetrics.totalCodToCollect.toLocaleString()} ج.م</span>
            </div>
            {dayMetrics.totalCodToCollect > 0 && (
              <div className="w-16 bg-slate-200 rounded-full h-2 overflow-hidden">
                <div 
                  className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, (dayMetrics.totalCodDelivered / dayMetrics.totalCodToCollect) * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>

      </div>

      {/* 4. Filter Tabs within Selected Day */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[42px] flex items-center gap-1.5 ${
            statusFilter === 'all'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>كل شحنات اليوم</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
            statusFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
          }`}>
            {dayOrders.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('out_for_delivery')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[42px] flex items-center gap-1.5 ${
            statusFilter === 'out_for_delivery'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          <span>قيد التنفيذ</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
            statusFilter === 'out_for_delivery' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-700'
          }`}>
            {dayMetrics.outForDelivery}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('delivered')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[42px] flex items-center gap-1.5 ${
            statusFilter === 'delivered'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>تم التسليم</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
            statusFilter === 'delivered' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-700'
          }`}>
            {dayMetrics.delivered}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('failed')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[42px] flex items-center gap-1.5 ${
            statusFilter === 'failed'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <XCircle className="w-3.5 h-3.5" />
          <span>متعثر</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
            statusFilter === 'failed' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
          }`}>
            {dayMetrics.failed}
          </span>
        </button>

        {dayReturns.length > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('returns')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[42px] flex items-center gap-1.5 ${
              statusFilter === 'returns'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>مرتجع ↩️</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
              statusFilter === 'returns' ? 'bg-white/20 text-white' : 'bg-purple-100 text-purple-700'
            }`}>
              {dayReturns.length}
            </span>
          </button>
        )}

      </div>

      {/* 5. Assigned Returns Section (If filtered to returns or default view) */}
      {(statusFilter === 'returns' || (statusFilter === 'all' && dayReturns.length > 0)) && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 px-1">
            <RotateCcw className="w-4 h-4 text-purple-600" />
            <h3 className="text-sm font-black text-slate-900">مرتجعات مسندة إليك ({dayReturns.length})</h3>
          </div>

          <div className="space-y-3">
            {dayReturns.map((ret) => (
              <div
                key={ret.id}
                className="bg-white rounded-2xl border-2 border-purple-200 p-4 shadow-xs hover:border-purple-300 transition-all"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-purple-100 text-purple-800 font-mono">
                        {ret.return_number}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                        مرتجع ↩️
                      </span>
                      <span className="text-xs font-bold text-slate-500 font-medium">
                        {ret.status === 'created' ? 'مطلوب الاستلام' : ret.status === 'with_courier' ? 'مع المندوب' : 'تم الإرجاع'}
                      </span>
                    </div>
                    <div className="text-base font-black text-slate-900 mt-1.5">
                      {ret.customer_name}
                    </div>
                  </div>

                  <div className="text-end">
                    <div className="text-xs text-slate-500 font-medium font-medium">قيمة المرتجع</div>
                    <div className="text-lg font-black font-mono text-purple-700 mt-0.5">
                      {ret.total_return_amount.toLocaleString()} <span className="text-xs">ج.م</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600 bg-purple-50/50 p-2.5 rounded-xl border border-purple-100">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                    <span className="truncate">{ret.return_address}</span>
                  </div>
                  {ret.notes && (
                    <div className="text-[11px] text-slate-500 font-medium mt-1">
                      ملاحظات: {ret.notes}
                    </div>
                  )}
                </div>

                {/* Return Actions for Courier */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${ret.customer_phone}`}
                      className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition min-h-[40px]"
                    >
                      <Phone className="w-3.5 h-3.5 text-blue-600" />
                      <span>اتصال</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => openWhatsAppChat(ret.customer_phone, `مرحبًا ${ret.customer_name}، بخصوص طلب الإرجاع ${ret.return_number}`)}
                      className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition min-h-[40px]"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                      <span>واتساب</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {ret.status === 'created' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReturn(ret);
                          setTargetReturnStatus('with_courier');
                          setIsReturnActionModalOpen(true);
                        }}
                        className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition shadow-xs min-h-[40px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>استلام المرتجع من العميل</span>
                      </button>
                    )}
                    {ret.status === 'with_courier' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReturn(ret);
                          setTargetReturnStatus('returned');
                          setIsReturnActionModalOpen(true);
                        }}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs min-h-[40px] flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>تسليم المرتجع للفرع/المخزن</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Main Shipments List (Mobile First Cards) */}
      {statusFilter !== 'returns' && (
        <div className="space-y-3">
          
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-black text-slate-900">
              شحنات التوصيل ({displayedOrders.length})
            </h3>
            <span className="text-xs text-slate-500 font-medium font-medium">
              مرتبة حسب الأولوية التشغيلية
            </span>
          </div>

          {displayedOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center mb-3">
                <PackageCheck className="w-7 h-7" />
              </div>
              <h4 className="text-base font-black text-slate-900">لا توجد شحنات مطابقة في هذا اليوم</h4>
              <p className="text-xs text-slate-500 font-medium font-medium mt-1 max-w-sm mx-auto">
                يمكنك التبديل لتاريخ آخر من شريط الأيام بالأعلى، أو تغيير فلتر العرض.
              </p>
            </div>
          ) : (
            displayedOrders.map((order) => {
              const isOutForDelivery = order.status === 'out_for_delivery';
              const isDelivered = order.status === 'delivered';
              const isFailed = order.status === 'failed';
              const storeName = merchantsMap[order.merchant_id] || 'متجر معتمد';

              return (
                <div
                  key={order.id}
                  className={`bg-white rounded-2xl border transition-all p-4 shadow-xs ${
                    isOutForDelivery 
                      ? 'border-blue-300 ring-2 ring-blue-500/10' 
                      : isDelivered 
                      ? 'border-emerald-200 opacity-90' 
                      : isFailed 
                      ? 'border-rose-200' 
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  
                  {/* Card Header: Order #, Store, Status */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs bg-slate-100 text-slate-800 px-2.5 py-0.5 rounded-lg">
                          {order.order_number}
                        </span>
                        {renderStatusBadge(order.status)}
                        {order.customer_response_status === 'confirmed' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Check className="w-3 h-3" />
                            <span>مؤكد من العميل</span>
                          </span>
                        )}
                      </div>
                      <div className="text-base font-black text-slate-900 mt-1.5 flex items-center gap-2">
                        <span>{order.customer_name}</span>
                        <span className="text-xs font-bold text-slate-500 font-medium">({storeName})</span>
                      </div>
                    </div>

                    {/* COD Amount Badge */}
                    <div className="text-end shrink-0">
                      <div className="text-[11px] font-bold text-slate-500 font-medium">مبلغ التحصيل</div>
                      <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
                        {order.cod_amount.toLocaleString()} <span className="text-xs font-bold text-slate-500 font-medium">ج.م</span>
                      </div>
                    </div>
                  </div>

                  {/* Customer Details & Location */}
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    
                    {/* Location */}
                    <div className="flex items-start gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                      <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {order.governorate ? `${governorateLabelAr(order.governorate)} - ` : ''}{order.city_area || 'المنطقة'}
                        </div>
                        <div className="text-slate-600 mt-0.5 line-clamp-2">
                          {order.customer_address}
                        </div>
                        {order.customer_landmark && (
                          <div className="text-[11px] text-amber-700 font-medium mt-1">
                            علامة: {order.customer_landmark}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Delivery Window & Notes */}
                    <div className="flex flex-col justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                        <div>
                          <div className="font-bold text-slate-800">
                            {order.delivery_from && order.delivery_to 
                              ? `${order.delivery_from} إلى ${order.delivery_to}`
                              : 'طوال اليوم'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium">فترة التسليم المحددة</div>
                        </div>
                      </div>

                      {order.notes && (
                        <div className="text-[11px] text-slate-600 font-medium mt-2 bg-white/80 p-1.5 rounded-lg border border-slate-200">
                          ملاحظة: {order.notes}
                        </div>
                      )}
                    </div>

                  </div>

                  {/* Card Bottom: Quick Actions Bar (Mobile First) */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    
                    {/* 1-Tap Direct Call & WhatsApp Buttons */}
                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${order.customer_phone}`}
                        className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-bold flex items-center gap-1.5 transition min-h-[42px] cursor-pointer"
                      >
                        <Phone className="w-4 h-4 text-blue-600" />
                        <span>اتصال</span>
                      </a>
                      
                      <button
                        type="button"
                        onClick={() => {
                          const msg = generateWhatsAppConfirmationMessage({
                            order,
                            merchantName: storeName,
                            companyName: session?.company?.name || 'شركة الشحن',
                          });
                          openWhatsAppChat(order.customer_phone, msg);
                        }}
                        className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition min-h-[42px] cursor-pointer"
                      >
                        <MessageSquare className="w-4 h-4 text-emerald-600" />
                        <span>واتساب</span>
                      </button>
                    </div>

                    {/* Operational Action Buttons */}
                    <div className="flex items-center gap-2 ms-auto">
                      
                      {/* Primary Open Shipment Button */}
                      <button
                        type="button"
                        onClick={() => navigate(`/courier/orders/${order.id}`)}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition min-h-[42px] cursor-pointer"
                      >
                        <Eye className="w-4 h-4 text-slate-600" />
                        <span>فتح الشحنة</span>
                      </button>

                      {/* Dynamic Workflow Actions */}
                      {!isDelivered && (
                        <>
                          {!isOutForDelivery && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOrder(order);
                                setIsStartDeliveryModalOpen(true);
                              }}
                              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-xs min-h-[42px] cursor-pointer"
                            >
                              <Truck className="w-4 h-4" />
                              <span>بدء خط السير</span>
                            </button>
                          )}

                          {isOutForDelivery && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setIsMarkDeliveredModalOpen(true);
                                }}
                                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-xs min-h-[42px] cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>تم التسليم</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrder(order);
                                  setIsFailureModalOpen(true);
                                }}
                                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition min-h-[42px] cursor-pointer"
                              >
                                <XCircle className="w-4 h-4 text-rose-600" />
                                <span>تسجيل تعثر</span>
                              </button>
                            </>
                          )}
                        </>
                      )}

                      {isDelivered && (
                        <div className="flex items-center gap-1 text-emerald-700 text-xs font-bold px-3 py-2 bg-emerald-50 rounded-xl border border-emerald-200">
                          <CheckCheck className="w-4 h-4 text-emerald-600" />
                          <span>تم تسليمها بنجاح</span>
                        </div>
                      )}

                    </div>

                  </div>

                </div>
              );
            })
          )}

        </div>
      )}

      {/* ======================================================== */}
      {/* MODALS */}
      {/* ======================================================== */}

      {/* 1. Modal: Start Delivery Confirmation */}
      <Modal
        isOpen={isStartDeliveryModalOpen}
        onClose={() => {
          setIsStartDeliveryModalOpen(false);
          setSelectedOrder(null);
        }}
        title="بدء خط السير للشحنة"
        size="md"
      >
        <div className="space-y-4">
          <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100 flex items-start gap-3">
            <Truck className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-blue-950 text-sm">تأكيد الانتقال للعميل</h4>
              <p className="text-xs text-blue-700 mt-1">
                سيتم تحديث حالة الشحنة <strong className="font-mono">{selectedOrder?.order_number}</strong> إلى (قيد التوصيل) وإشعار إدارة العمليات.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1.5">
            <div><strong>العميل:</strong> {selectedOrder?.customer_name}</div>
            <div><strong>العنوان:</strong> {selectedOrder?.customer_address}</div>
            <div><strong>المبلغ المطلوب:</strong> <span className="font-bold text-blue-700">{selectedOrder?.cod_amount} ج.م</span></div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsStartDeliveryModalOpen(false);
                setSelectedOrder(null);
              }}
              className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold transition min-h-[42px]"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleStartDelivery}
              disabled={isSubmittingAction}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs min-h-[42px] disabled:opacity-50"
            >
              {isSubmittingAction ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Truck className="w-4 h-4" />
              )}
              <span>تأكيد والبدء الآن</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* 2. Modal: Mark Delivered Confirmation with COD summary */}
      <Modal
        isOpen={isMarkDeliveredModalOpen}
        onClose={() => {
          setIsMarkDeliveredModalOpen(false);
          setSelectedOrder(null);
        }}
        title="تأكيد تسليم الشحنة واستلام المبلغ"
        size="md"
      >
        <div className="space-y-4">
          <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100 flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-emerald-950 text-sm">تسليم ناجح وتحصيل COD</h4>
              <p className="text-xs text-emerald-700 mt-1">
                يرجى التأكد من استلام كامل مبلغ التحصيل من العميل قبل التأكيد.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-center">
            <div className="text-xs text-slate-500 font-medium font-medium">المبلغ المطلوب تحصيله كاش</div>
            <div className="text-3xl font-black font-mono text-emerald-700 mt-1">
              {selectedOrder?.cod_amount.toLocaleString()} <span className="text-sm">ج.م</span>
            </div>
            <div className="text-xs text-slate-600 mt-2">
              العميل: <strong className="text-slate-900">{selectedOrder?.customer_name}</strong>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsMarkDeliveredModalOpen(false);
                setSelectedOrder(null);
              }}
              className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold transition min-h-[42px]"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleMarkDelivered}
              disabled={isSubmittingAction}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs min-h-[42px] disabled:opacity-50"
            >
              {isSubmittingAction ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>تم استلام المبلغ وتسليم الشحنة</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* 3. Modal: Mark Delivery Failed with Reason */}
      <Modal
        isOpen={isFailureModalOpen}
        onClose={() => {
          setIsFailureModalOpen(false);
          setSelectedOrder(null);
        }}
        title="تسجيل تعثر تسليم الشحنة"
        size="md"
      >
        <div className="space-y-4">
          <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-100 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-rose-950 text-xs">تسجيل سبب التعثر بدقة</h4>
              <p className="text-xs text-rose-700 mt-0.5">
                الشحنة <strong className="font-mono">{selectedOrder?.order_number}</strong> — اختر السبب المناسب لمتابعة خدمة العملاء.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              سبب التعثر الرئيسي *
            </label>
            <select
              value={failureReason}
              onChange={(e) => setFailureReason(e.target.value as DeliveryFailureReason)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-bold bg-white focus:ring-2 focus:ring-rose-500 focus:outline-hidden"
            >
              {FAILURE_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              ملاحظات إضافية من المندوب
            </label>
            <textarea
              value={failureNote}
              onChange={(e) => setFailureNote(e.target.value)}
              placeholder="اكتب أي تفاصيل أخرى (مثل: تم الاتصال 3 مرات، العميل طلب تأجيل للغد...)"
              rows={3}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-rose-500 focus:outline-hidden resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsFailureModalOpen(false);
                setSelectedOrder(null);
              }}
              className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold transition min-h-[42px]"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleMarkFailed}
              disabled={isSubmittingAction}
              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs min-h-[42px] disabled:opacity-50"
            >
              {isSubmittingAction ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
              <span>تأكيد تسجيل التعثر</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* 4. Modal: Update Return Status */}
      <Modal
        isOpen={isReturnActionModalOpen}
        onClose={() => {
          setIsReturnActionModalOpen(false);
          setSelectedReturn(null);
        }}
        title="تحديث حالة المرتجع المسند"
        size="md"
      >
        <div className="space-y-4">
          <div className="p-3.5 bg-purple-50 rounded-2xl border border-purple-100 flex items-start gap-3">
            <RotateCcw className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-purple-950 text-xs">إجراء المرتجع</h4>
              <p className="text-xs text-purple-700 mt-0.5">
                المرتجع <strong className="font-mono">{selectedReturn?.return_number}</strong> للعميل {selectedReturn?.customer_name}.
              </p>
            </div>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            {targetReturnStatus === 'with_courier' ? (
              <p className="text-slate-700">
                هل قمت باستلام الشحنة المرتجعة من العميل بنجاح؟ سيتم تغيير الحالة إلى <strong>(مع المندوب)</strong>.
              </p>
            ) : (
              <p className="text-slate-700">
                هل قمت بتسليم الشحنة المرتجعة إلى فرع/مخزن الشركة؟ سيتم تغيير الحالة إلى <strong>(تم الإرجاع)</strong>.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsReturnActionModalOpen(false);
                setSelectedReturn(null);
              }}
              className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold transition min-h-[42px]"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleUpdateReturnStatus}
              disabled={isSubmittingAction}
              className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs min-h-[42px] disabled:opacity-50"
            >
              {isSubmittingAction ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>تأكيد الإجراء</span>
            </button>
          </div>
        </div>
      </Modal>

    </div>
  );
};
