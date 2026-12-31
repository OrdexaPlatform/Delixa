/**
 * Subscription plan limits — one place for the arithmetic that decides whether
 * a company may create another shipment.
 *
 * A company's own max_orders wins over the plan's order_limit; 0 or empty on
 * both means unlimited. Usage is counted from the start of the current billing
 * cycle, not from the beginning of time, so a long-standing customer is not
 * punished for orders from previous months.
 */

export const CYCLE_MONTHS = { monthly: 1, quarterly: 3, semi_annual: 6, annual: 12 };

/** Add whole months without the 31st-of-the-month drift. */
export function addMonthsClamped(date, months) {
  const d = new Date(date.getTime());
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d;
}

/** First moment of the billing cycle that contains `now`. */
export function cycleStart(subscriptionStartDate, billingCycle, now = new Date()) {
  if (!subscriptionStartDate) return null;
  const start = new Date(subscriptionStartDate);
  if (Number.isNaN(start.getTime())) return null;
  const step = CYCLE_MONTHS[String(billingCycle || 'monthly')] || 1;
  let cursor = start;
  let guard = 0;
  while (guard < 240) {
    const next = addMonthsClamped(cursor, step);
    if (next.getTime() > now.getTime()) break;
    cursor = next;
    guard += 1;
  }
  return cursor;
}

/** The number of shipments this company may create per cycle (null = unlimited). */
export function effectiveLimit(company = {}, plan = {}) {
  const own = Number(company?.max_orders);
  if (Number.isFinite(own) && own > 0) return own;
  const fromPlan = Number(plan?.order_limit);
  if (Number.isFinite(fromPlan) && fromPlan > 0) return fromPlan;
  return null;
}

/**
 * The cap for couriers or merchants. These are head-count limits, not per
 * cycle: the company's own max_* wins over the plan's *_limit.
 */
export function effectiveHeadcountLimit(company = {}, plan = {}, kind = 'couriers') {
  const ownKey = kind === 'couriers' ? 'max_couriers' : 'max_merchants';
  const planKey = kind === 'couriers' ? 'courier_limit' : 'merchant_limit';
  const own = Number(company?.[ownKey]);
  if (Number.isFinite(own) && own > 0) return own;
  const fromPlan = Number(plan?.[planKey]);
  if (Number.isFinite(fromPlan) && fromPlan > 0) return fromPlan;
  return null;
}

/** Arabic message for a blocked courier/merchant create. */
export function headcountMessageAr(kind, state) {
  const label = kind === 'couriers' ? 'المناديب' : 'المتاجر';
  return `وصلت لحد ${label} في باقتك (${state?.used ?? 0} من ${state?.limit ?? 0}). رقّي الباقة من صفحة الاشتراك عشان تضيف ${kind === 'couriers' ? 'مندوب' : 'متجر'} جديد.`;
}

export function limitState({ used = 0, limit = null } = {}) {
  const u = Math.max(0, Number(used) || 0);
  const l = Number(limit);
  if (limit === null || limit === undefined || !Number.isFinite(l) || l <= 0) {
    return { used: u, limit: null, remaining: null, blocked: false, percent: 0 };
  }
  return {
    used: u,
    limit: l,
    remaining: Math.max(0, l - u),
    blocked: u >= l,
    percent: Math.min(100, Math.round((u / l) * 100)),
  };
}

/** Arabic message for a blocked create, shown to the company as-is. */
export function limitMessageAr(state, needed = 1) {
  const limit = state?.limit ?? 0;
  if (needed > 1) {
    return `باقتك تسمح بـ ${limit} شحنة في الدورة، واستخدمت ${state?.used ?? 0}. الفاضل ${state?.remaining ?? 0} شحنة، والدفعة فيها ${needed}. قلّل عدد الشحنات أو رقّي الباقة.`;
  }
  return `وصلت لحد الشحنات في باقتك (${state?.used ?? 0} من ${limit}). رقّي الباقة من صفحة الاشتراك عشان تكمل إنشاء شحنات.`;
}
