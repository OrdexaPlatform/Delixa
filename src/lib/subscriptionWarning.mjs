/**
 * The subscription is about to run out.
 *
 * A company that only learns on the day its account stops working has already
 * lost a day of shipping, so the platform warns it a week ahead and again on
 * the last day. Both the banner and the bell read from here, so they can never
 * disagree about how many days are left.
 */

export const WARNING_WINDOW_DAYS = 7;

/** Whole days from today to the last day of the subscription (0 = ends today). */
export function daysUntil(endDate, now = new Date()) {
  if (!endDate) return null;
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return null;
  const lastMoment = new Date(end);
  lastMoment.setHours(23, 59, 59, 999);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.floor((lastMoment.getTime() - today.getTime()) / 86400000);
}

const empty = (days) => ({ level: null, days, titleAr: '', messageAr: '' });

export function subscriptionWarning(company = {}, now = new Date()) {
  const days = daysUntil(company?.subscription_end_date, now);
  if (days === null) return empty(null);

  if (days < 0) {
    return {
      level: 'expired',
      days,
      titleAr: 'انتهى الاشتراك',
      messageAr: 'انتهى اشتراكك — بياناتك محفوظة وتقدر تصدّرها، بس عمليات التشغيل مقفولة لحد التجديد.',
    };
  }

  if (days <= 1) {
    return {
      level: 'last_day',
      days,
      titleAr: days === 0 ? 'اشتراكك ينتهي النهارده' : 'اشتراكك ينتهي بكرة',
      messageAr:
        days === 0
          ? 'اشتراكك بينتهي النهارده. جدّده عشان الشحن ما يقفش بكرة.'
          : 'باقي يوم واحد على انتهاء الاشتراك. جدّده عشان الشحن ما يقفش.',
    };
  }

  if (days <= WARNING_WINDOW_DAYS) {
    return {
      level: 'week',
      days,
      titleAr: 'اشتراكك قرب ينتهي',
      messageAr: `باقي ${days} أيام على انتهاء الاشتراك (${company?.subscription_end_date ? String(company.subscription_end_date).slice(0, 10) : ''}). جدّده قبل ما عمليات الشحن تقف.`,
    };
  }

  return empty(days);
}
