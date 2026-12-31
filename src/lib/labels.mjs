/**
 * Arabic labels for stored codes. Plain ESM so tests can assert that no raw
 * English value can ever reach a screen.
 */

export const ORDER_LABELS = {
  pending: 'جديدة',
  assigned: 'مُسندة',
  picked_up: 'تم الاستلام',
  out_for_delivery: 'في الطريق',
  delivered: 'تم التسليم',
  failed: 'متعثرة',
  returned: 'مرتجعة',
  cancelled: 'ملغاة',
  postponed: 'مؤجلة',
  in_transit: 'في الطريق',
};

export const RETURN_LABELS = {
  created: 'تم الإنشاء',
  with_courier: 'مع المندوب',
  returned: 'تم الإرجاع للمتجر',
  pending: 'بانتظار المراجعة',
  approved: 'مقبولة',
  rejected: 'مرفوضة',
  received: 'تم الاستلام',
  completed: 'مكتملة',
  cancelled: 'ملغاة',
};

export const PAYMENT_METHOD_LABELS = {
  cash: 'نقدي',
  instapay: 'إنستاباي',
  vodafone_cash: 'فودافون كاش',
  bank_transfer: 'تحويل بنكي',
  manual_bank_transfer: 'تحويل بنكي يدوي',
  card: 'بطاقة',
  wallet: 'محفظة إلكترونية',
  other: 'أخرى',
};

export const REASON_LABELS = {
  customer_refused: 'رفض العميل الاستلام (عدم الرغبة)',
  damaged_shipment: 'تلف أو عيب في المنتج',
  wrong_address: 'تعذر الوصول / خطأ في العنوان',
  customer_unavailable: 'العميل غير متواجد ومغلق',
  customer_cancellation: 'إلغاء الطلب من قبل العميل',
  merchant_request: 'طلب استرجاع من التاجر',
  other: 'أسباب أخرى',
};

export const PAYMENT_LABELS = {
  pending: 'بانتظار الدفع',
  approved: 'مدفوع',
  paid: 'مدفوع',
  rejected: 'مرفوض',
  refunded: 'مسترد',
  failed: 'فاشل',
};

export const COURIER_LABELS = {
  active: 'نشط',
  inactive: 'موقوف',
  suspended: 'موقوف',
  pending: 'بانتظار التفعيل',
};

export const EVENT_TYPE_LABELS = {
  created: 'إنشاء شحنة',
  assigned: 'إسناد لمندوب',
  picked_up: 'تم الاستلام',
  out_for_delivery: 'خرجت للتوصيل',
  delivered: 'تسليم ناجح',
  failed: 'تعثر التسليم',
  cancelled: 'إلغاء الشحنة',
  status_changed: 'تغيير حالة',
  customer_confirmed: 'تأكيد من العميل',
  customer_rescheduled: 'تأجيل من العميل',
  customer_cancelled: 'إلغاء من العميل',
  return_created: 'إنشاء إرجاع',
  return_started: 'بدء نقل المرتجع',
  return_completed: 'اكتمال الإرجاع',
  return_cancelled: 'إلغاء الإرجاع',
};

export const pickLabel = (map, status) => {
  if (!status) return '—';
  return map[status] || status || '—';
};

export const orderStatusLabelAr = (status) => pickLabel(ORDER_LABELS, status);
export const returnStatusLabelAr = (status) => pickLabel(RETURN_LABELS, status);
export const paymentStatusLabelAr = (status) => pickLabel(PAYMENT_LABELS, status);
export const courierStatusLabelAr = (status) => pickLabel(COURIER_LABELS, status);
export const paymentMethodLabelAr = (method) => pickLabel(PAYMENT_METHOD_LABELS, method);
export const returnReasonLabelAr = (reason) => pickLabel(REASON_LABELS, reason);

/** Strip a Latin translation in parentheses: 'القاهرة (Cairo)' → 'القاهرة'. */
export const stripLatinParen = (text) =>
  String(text ?? '').replace(/\s*\([A-Za-z][A-Za-z0-9 .&/'’,:/+-]*\)/g, '').trim();

/** Governorates are stored with their English name in parentheses; show Arabic only. */
export const governorateLabelAr = (value) => stripLatinParen(value) || '—';

/** An activity row never shows the stored code; an unknown one reads «تحديث». */
export const eventTypeLabelAr = (type) => EVENT_TYPE_LABELS[type] || 'تحديث';
