import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { 
  db, 
  FAILURE_REASONS, 
  FAILURE_REASONS_MAP, 
  getFailureReasonLabel, 
  subscribeOrderUpdates 
} from '../../lib/db';
import { openWhatsAppChat, generateWhatsAppConfirmationMessage, getConfirmationUrl } from '../../lib/whatsapp';
import { Order, OrderStatus, DeliveryFailureReason } from '../../types';
import { Modal } from '../../components/common/Modal';
import { CourierDateSelector } from '../../components/courier/CourierDateSelector';
import { getTodayDateString } from '../../utils/dateUtils';
import { 
  Package, 
  Search, 
  Phone, 
  MapPin, 
  CheckCircle2, 
  Clock, 
  Truck, 
  XCircle, 
  AlertTriangle,
  MessageSquare, 
  Copy, 
  CalendarClock, 
  Store, 
  Check, 
  Eye,
  CheckCheck
} from 'lucide-react';

interface CourierOrdersPageProps {
  navigate?: (path: string) => void;
}

export const CourierOrdersPage: React.FC<CourierOrdersPageProps> = ({ navigate }) => {
  const { session } = useAuth();
  const { t, isRTL } = useLanguage();
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [orders, setOrders] = useState<Order[]>([]);
  const [merchantsMap, setMerchantsMap] = useState<Record<string, string>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'out_for_delivery' | 'confirmed' | 'rescheduled' | 'waiting' | 'delivered' | 'failed'>('all');

  // Modals & Action States
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isStartDeliveryModalOpen, setIsStartDeliveryModalOpen] = useState(false);
  const [isMarkDeliveredModalOpen, setIsMarkDeliveredModalOpen] = useState(false);
  const [isFailureModalOpen, setIsFailureModalOpen] = useState(false);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // Failure Modal Fields
  const [failureReason, setFailureReason] = useState<DeliveryFailureReason>('customer_unavailable');
  const [failureNote, setFailureNote] = useState('');

  const loadOrders = async () => {
    if (!session || !session.courier) return;
    const companyId = session.company.id;
    const courierId = session.courier.id;

    const list = await db.getOrders(companyId, courierId);
    
    // Sort orders by operational priority
    const sorted = [...list].sort((a, b) => {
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

      const timeA = a.delivery_from || '00:00';
      const timeB = b.delivery_from || '00:00';
      return timeA.localeCompare(timeB);
    });

    setOrders(sorted);

    // Map merchants
    const merchants = await db.getMerchants(companyId);
    const mMap: Record<string, string> = {};
    merchants.forEach((m) => {
      mMap[m.id] = m.store_name;
    });
    setMerchantsMap(mMap);
  };

  useEffect(() => {
    loadOrders();

    const unsubscribe = subscribeOrderUpdates(() => {
      loadOrders();
    });

    return () => unsubscribe();
  }, [session]);

  // Counts per date for the DateSelector badges
  const shipmentCountByDate = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      const d = o.delivery_date || o.created_at?.split('T')[0];
      if (d) {
        counts[d] = (counts[d] || 0) + 1;
      }
    });
    return counts;
  }, [orders]);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const orderDate = order.delivery_date || order.created_at?.split('T')[0];
      if (selectedDate && orderDate !== selectedDate) {
        return false;
      }

      // Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesSearch =
          order.order_number.toLowerCase().includes(term) ||
          order.customer_name.toLowerCase().includes(term) ||
          order.customer_phone.includes(term) ||
          order.customer_address.toLowerCase().includes(term) ||
          (merchantsMap[order.merchant_id] || '').toLowerCase().includes(term);

        if (!matchesSearch) return false;
      }

      // Status filter
      if (statusFilter === 'out_for_delivery') {
        return order.status === 'out_for_delivery';
      }
      if (statusFilter === 'confirmed') {
        return (
          order.customer_response_status === 'confirmed' &&
          order.status !== 'delivered' &&
          order.status !== 'failed' &&
          order.status !== 'cancelled'
        );
      }
      if (statusFilter === 'rescheduled') {
        return order.customer_response_status === 'reschedule_requested';
      }
      if (statusFilter === 'waiting') {
        return (
          (!order.customer_response_status || order.customer_response_status === 'pending') &&
          order.status !== 'delivered' &&
          order.status !== 'failed' &&
          order.status !== 'cancelled'
        );
      }
      if (statusFilter === 'delivered') {
        return order.status === 'delivered';
      }
      if (statusFilter === 'failed') {
        return order.status === 'failed';
      }

      return true;
    });
  }, [orders, selectedDate, searchTerm, statusFilter, merchantsMap]);

  const isReadOnly = session?.company?.status === 'suspended';

  // Quick Action Handlers
  const confirmStartDelivery = async () => {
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
      await loadOrders();
    } catch (err: any) {
      showToast('error', 'فشل بدء التوصيل', err.message || 'حدث خطأ');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const confirmMarkDelivered = async () => {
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
      await loadOrders();
    } catch (err: any) {
      showToast('error', 'فشل تأكيد التسليم', err.message || 'حدث خطأ');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const confirmFailedDelivery = async () => {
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
      await loadOrders();
    } catch (err: any) {
      showToast('error', 'فشل تسجيل التعثر', err.message || 'حدث خطأ');
    } finally {
      setIsSubmittingAction(false);
    }
  };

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

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-20 select-none">
      
      {/* 1. Header & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs">
        <div>
          <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Truck className="w-5 h-5 text-blue-600" />
            <span>جدول شحنات التوصيل</span>
          </h1>
          <p className="text-xs text-slate-500 font-medium font-medium mt-0.5">
            عرض وتنفيذ الشحنات والتواصل السريع مع العملاء
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <span className="text-xs text-slate-500 font-medium font-medium">الشحنات المعروضة:</span>
          <span className="font-mono text-sm font-black px-2.5 py-1 bg-slate-900 text-white rounded-xl">
            {filteredOrders.length}
          </span>
        </div>
      </div>

      {/* 2. Work Day Selector */}
      <CourierDateSelector
        selectedDate={selectedDate}
        onSelectDate={(date) => {
          setSelectedDate(date);
          setStatusFilter('all');
        }}
        shipmentCountByDate={shipmentCountByDate}
      />

      {/* 3. Search Bar */}
      <div className="relative">
        <Search className={`absolute top-1/2 -translate-y-1/2 ${isRTL ? 'right-3.5' : 'left-3.5'} w-4 h-4 text-slate-400`} />
        <input
          id="courier-search-input"
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="البحث برقم الشحنة، اسم العميل، الهاتف، العنوان أو المتجر..."
          className={`w-full py-3 ${isRTL ? 'pr-10 pl-4' : 'pl-10 pr-4'} bg-white border border-slate-200/90 rounded-2xl text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none shadow-xs font-medium`}
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className={`absolute top-1/2 -translate-y-1/2 ${isRTL ? 'left-3' : 'right-3'} text-xs text-slate-400 hover:text-slate-600 font-bold`}
          >
            مسح
          </button>
        )}
      </div>

      {/* 4. Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[42px] ${
            statusFilter === 'all'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          الكل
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
          <span>قيد التوصيل</span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('confirmed')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[42px] flex items-center gap-1.5 ${
            statusFilter === 'confirmed'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>مؤكد من العميل</span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('rescheduled')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer min-h-[42px] flex items-center gap-1.5 ${
            statusFilter === 'rescheduled'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5" />
          <span>طلب تأجيل</span>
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
        </button>
      </div>

      {/* 5. Orders List */}
      <div className="space-y-3">
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center mb-3">
              <Package className="w-7 h-7" />
            </div>
            <h4 className="text-base font-black text-slate-900">لا توجد شحنات مطابقة</h4>
            <p className="text-xs text-slate-500 font-medium font-medium mt-1 max-w-sm mx-auto">
              جرب تغيير تاريخ يوم العمل أو البحث بكلمة مختلفة.
            </p>
          </div>
        ) : (
          filteredOrders.map((order) => {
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
                {/* Header */}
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

                  <div className="text-end shrink-0">
                    <div className="text-[11px] font-bold text-slate-500 font-medium">مبلغ التحصيل (COD)</div>
                    <div className="text-lg font-black font-mono text-slate-900 mt-0.5">
                      {order.cod_amount.toLocaleString()} <span className="text-xs font-bold text-slate-500 font-medium">ج.م</span>
                    </div>
                  </div>
                </div>

                {/* Details */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="flex items-start gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                    <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {order.governorate ? `${order.governorate} - ` : ''}{order.city_area || 'المنطقة'}
                      </div>
                      <div className="text-slate-600 mt-0.5 line-clamp-2">
                        {order.customer_address}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-800">
                          {order.delivery_from && order.delivery_to 
                            ? `${order.delivery_from} إلى ${order.delivery_to}`
                            : 'طوال اليوم'}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium">فترة التسليم</div>
                      </div>
                    </div>
                    {order.notes && (
                      <div className="text-[11px] text-slate-600 font-medium mt-1 truncate">
                        ملاحظة: {order.notes}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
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

                  <div className="flex items-center gap-2 ms-auto">
                    <button
                      type="button"
                      onClick={() => navigate && navigate(`/courier/orders/${order.id}`)}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition min-h-[42px] cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-slate-600" />
                      <span>فتح الشحنة</span>
                    </button>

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
                              <span>تعثر</span>
                            </button>
                          </>
                        )}
                      </>
                    )}

                    {isDelivered && (
                      <div className="flex items-center gap-1 text-emerald-700 text-xs font-bold px-3 py-2 bg-emerald-50 rounded-xl border border-emerald-200">
                        <CheckCheck className="w-4 h-4 text-emerald-600" />
                        <span>تم التسليم بنجاح</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modals */}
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
                سيتم تحديث حالة الشحنة <strong className="font-mono">{selectedOrder?.order_number}</strong> إلى (قيد التوصيل).
              </p>
            </div>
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
              onClick={confirmStartDelivery}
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

      {/* 2. Modal: Mark Delivered Confirmation */}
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
                المبلغ المطلوب تحصيله كاش: <strong className="font-mono font-black text-emerald-900">{selectedOrder?.cod_amount} ج.م</strong>
              </p>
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
              onClick={confirmMarkDelivered}
              disabled={isSubmittingAction}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs min-h-[42px] disabled:opacity-50"
            >
              {isSubmittingAction ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>تم استلام المبلغ والتسليم</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* 3. Modal: Mark Delivery Failed */}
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
              ملاحظات إضافية
            </label>
            <textarea
              value={failureNote}
              onChange={(e) => setFailureNote(e.target.value)}
              placeholder="اكتب أي ملاحظة عن سبب التعثر..."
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
              onClick={confirmFailedDelivery}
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

    </div>
  );
};
