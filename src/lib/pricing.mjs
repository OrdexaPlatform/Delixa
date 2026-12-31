/**
 * How a company pays.
 *
 * Every company gets 15 free days counted from its first shipment, with no
 * ceiling on shipments, couriers or merchants. After that it pays one of four
 * ways, chosen at registration:
 *
 *   wallet     one pound per shipment, taken from the balance at creation
 *   5,000      3,000 EGP a month for 5,000 shipments
 *   15,000     7,500 EGP a month for 15,000 shipments
 *   40,000     16,000 EGP a month for 40,000 shipments
 *
 * A package month starts the day after the free period ends. Inside a package
 * the cap applies; anything above it costs the same pound per shipment as the
 * wallet. A company may switch systems, and the switch takes effect with the
 * next month, never in the middle of a paid one.
 */
import { FREE_PERIOD_DAYS, SHIPMENT_FEE, MIN_TOPUP, walletState } from './wallet.mjs';

export { FREE_PERIOD_DAYS, SHIPMENT_FEE, MIN_TOPUP };

export const WALLET_MODE = 'wallet';

export const PACKAGES = [
  { code: 'package_5000', name: 'باقة ٥٬٠٠٠ شحنة', price: 3000, shipments: 5000 },
  { code: 'package_15000', name: 'باقة ١٥٬٠٠٠ شحنة', price: 7500, shipments: 15000 },
  { code: 'package_40000', name: 'باقة ٤٠٬٠٠٠ شحنة', price: 16000, shipments: 40000 },
];

export function packageByCode(code) {
  return PACKAGES.find((p) => p.code === code) || null;
}

const DAY = 86400000;

/** Months are added by calendar, keeping the day of the month where it exists. */
function addMonths(date, months) {
  const next = new Date(date.getTime());
  const day = next.getDate();
  next.setMonth(next.getMonth() + months);
  if (next.getDate() < day) next.setDate(0);
  return next;
}

/**
 * The first day of the package month that contains `now`. The first package
 * month starts the day the free period ends.
 */
export function packageCycleStart(freeUntil, now = new Date()) {
  if (!freeUntil) return null;
  const start = new Date(freeUntil);
  if (Number.isNaN(start.getTime())) return null;
  if (now.getTime() < start.getTime()) return null;
  let cursor = start;
  let guard = 0;
  while (guard < 240) {
    const next = addMonths(start, guard + 1);
    if (next.getTime() > now.getTime()) return cursor;
    cursor = next;
    guard += 1;
  }
  return cursor;
}

/** The first day of the month after `date`. */
export function nextMonthStart(date) {
  const start = new Date(date);
  if (Number.isNaN(start.getTime())) return null;
  const next = addMonths(start, 1);
  next.setHours(0, 0, 0, 0);
  return next;
}

/** A pending switch only takes effect once its date arrives. */
export function effectiveMode(company = {}, now = new Date()) {
  const pendingFrom = company?.pending_pricing_from ? new Date(company.pending_pricing_from) : null;
  if (
    company?.pending_pricing_mode &&
    pendingFrom &&
    !Number.isNaN(pendingFrom.getTime()) &&
    pendingFrom.getTime() <= now.getTime()
  ) {
    return company.pending_pricing_mode;
  }
  return company?.pricing_mode || WALLET_MODE;
}

/**
 * What this company pays for the next shipment, right now.
 * `charge` is what leaves the wallet; `cap` is the package ceiling when there
 * is one; `blocked` is true only when the wallet cannot cover a charge that is
 * actually due. Reading, reports and export never depend on this.
 */
export function pricingState({ company = {}, wallet = {}, shipmentsThisCycle = 0, now = new Date() } = {}) {
  const mode = effectiveMode(company, now);
  const base = walletState(wallet, now);

  if (base.inFreePeriod) {
    return {
      mode,
      inFreePeriod: true,
      freeUntil: base.freeUntil,
      daysLeftInFreePeriod: base.daysLeftInFreePeriod,
      balance: base.balance,
      cap: null,
      shipmentsThisCycle,
      charge: 0,
      blocked: false,
      needsTopUp: false,
    };
  }

  if (mode === WALLET_MODE) {
    const blocked = base.balance < SHIPMENT_FEE;
    return {
      mode,
      inFreePeriod: false,
      freeUntil: base.freeUntil,
      daysLeftInFreePeriod: 0,
      balance: base.balance,
      cap: null,
      shipmentsThisCycle,
      charge: SHIPMENT_FEE,
      blocked,
      needsTopUp: blocked,
    };
  }

  const plan = packageByCode(mode) || packageByCode(company?.package_code);
  const cap = plan ? plan.shipments : null;
  const withinCap = cap === null ? true : shipmentsThisCycle < cap;
  const charge = withinCap ? 0 : SHIPMENT_FEE;
  const blocked = charge > 0 && base.balance < charge;

  return {
    mode,
    inFreePeriod: false,
    freeUntil: base.freeUntil,
    daysLeftInFreePeriod: 0,
    balance: base.balance,
    cap,
    shipmentsThisCycle,
    charge,
    blocked,
    needsTopUp: blocked,
  };
}

/** The Arabic line the company sees when the wallet cannot cover the charge. */
export function pricingBlockMessageAr(state) {
  return `رصيد محفظتك ${Number(state?.balance ?? 0).toLocaleString()} ج.م ومش كفاية لشحنة جديدة (${SHIPMENT_FEE} ج.م للشحنة). اشحن رصيدك (أقل شحن ${MIN_TOPUP} ج.م) وكمّل شغل — القراءة والتقارير والتصدير شغالين عادي.`;
}
