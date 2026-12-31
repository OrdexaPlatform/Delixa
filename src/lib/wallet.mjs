/**
 * The company wallet.
 *
 * Pricing is prepaid: a company ships free for 15 days counted from its first
 * shipment (not from sign-up, so a company that registers and starts a month
 * later still gets its full free period), then pays one pound per shipment,
 * taken at the moment the shipment is created. There are no ceilings on
 * shipments, couriers or merchants.
 *
 * The balance only ever moves through a row in the ledger, so the number on
 * the screen and the history under it cannot disagree.
 */

export const FREE_PERIOD_DAYS = 15;
export const SHIPMENT_FEE = 1;
export const MIN_TOPUP = 1000;

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (value) => Math.round((num(value) + Number.EPSILON) * 100) / 100;

/** The free period ends 15 days after the first shipment. */
export function freeUntil(firstShipmentAt, days = FREE_PERIOD_DAYS) {
  if (!firstShipmentAt) return null;
  const start = new Date(firstShipmentAt);
  if (Number.isNaN(start.getTime())) return null;
  return new Date(start.getTime() + days * 86400000);
}

/**
 * Where the wallet stands right now.
 * `canShip` is false only when the free period is over and the balance cannot
 * cover one shipment: reading, reports and export never depend on this.
 */
export function walletState(wallet = {}, now = new Date()) {
  const balance = Math.max(0, round2(wallet?.balance));
  const until = wallet?.free_until ? new Date(wallet.free_until) : null;
  const validUntil = until && !Number.isNaN(until.getTime()) ? until : null;
  const inFreePeriod = Boolean(validUntil && validUntil.getTime() > now.getTime());
  const daysLeft = validUntil
    ? Math.max(0, Math.ceil((validUntil.getTime() - now.getTime()) / 86400000))
    : 0;
  const fee = inFreePeriod ? 0 : SHIPMENT_FEE;

  return {
    balance,
    inFreePeriod,
    freeUntil: validUntil ? validUntil.toISOString() : null,
    daysLeftInFreePeriod: inFreePeriod ? daysLeft : 0,
    fee,
    canShip: inFreePeriod || balance >= SHIPMENT_FEE,
    needsTopUp: !inFreePeriod && balance < SHIPMENT_FEE,
  };
}

/** The charge for creating one shipment now: zero inside the free period. */
export function shipmentFeeFor(wallet = {}, now = new Date()) {
  return walletState(wallet, now).fee;
}

/**
 * Take a charge off the balance. The balance never goes below zero: if the
 * wallet cannot cover it, nothing is charged and the caller must refuse.
 */
export function applyCharge(balance, amount) {
  const current = Math.max(0, round2(balance));
  const charge = Math.max(0, round2(amount));
  if (charge > current) return { balance: current, charged: 0, short: round2(charge - current) };
  return { balance: round2(current - charge), charged: charge, short: 0 };
}

/** Add an approved top-up. */
export function applyTopUp(balance, amount) {
  const topUp = Math.max(0, round2(amount));
  return round2(Math.max(0, round2(balance)) + topUp);
}

/**
 * The ledger's own total. It must equal the wallet balance; anything else is a
 * bug, so the screen shows this number and the API checks it.
 */
export function ledgerBalance(transactions = []) {
  return round2(
    (Array.isArray(transactions) ? transactions : []).reduce((sum, row) => sum + num(row?.amount), 0),
  );
}
