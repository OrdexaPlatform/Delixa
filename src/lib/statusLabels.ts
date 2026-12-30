/** Arabic labels for stored status codes, so no page shows a raw English value. */

const ORDER: Record<string, string> = {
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

const RETURN: Record<string, string> = {
  pending: 'بانتظار المراجعة',
  approved: 'مقبولة',
  rejected: 'مرفوضة',
  received: 'تم الاستلام',
  completed: 'مكتملة',
  cancelled: 'ملغاة',
};

const PAYMENT: Record<string, string> = {
  pending: 'بانتظار الدفع',
  approved: 'مدفوع',
  paid: 'مدفوع',
  rejected: 'مرفوض',
  refunded: 'مسترد',
  failed: 'فاشل',
};

const COURIER: Record<string, string> = {
  active: 'نشط',
  inactive: 'موقوف',
  suspended: 'موقوف',
  pending: 'بانتظار التفعيل',
};

const pick = (map: Record<string, string>, status?: string) => {
  if (!status) return '—';
  return map[status] || status;
};

export const orderStatusLabelAr = (status?: string) => pick(ORDER, status);
export const returnStatusLabelAr = (status?: string) => pick(RETURN, status);
export const paymentStatusLabelAr = (status?: string) => pick(PAYMENT, status);
export const courierStatusLabelAr = (status?: string) => pick(COURIER, status);
