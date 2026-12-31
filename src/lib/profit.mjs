/**
 * What the company actually keeps.
 *
 * A shipping company charges the merchant a shipping fee and pays for two
 * trips on a return: one out and one back. Egyptian carriers bill the return
 * at the same rate as the delivery, so unless a company says otherwise the
 * return leg costs what the delivery costs.
 *
 * This module is the only place that arithmetic happens, and it reports the
 * two numbers a merchant cares about separately: profit before returns (what
 * the delivered work earned) and profit after returns (what is really left).
 *
 * Costs default to zero, so a company that never enters them sees its profit
 * equal its revenue instead of a made-up number.
 */

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (value) => Math.round((num(value) + Number.EPSILON) * 100) / 100;

const hasValue = (value) => value !== null && value !== undefined && String(value).trim() !== '';

/** A courier's own rate wins over the company default; blank means "use the default". */
export function courierDeliveryCost(courier, company = {}) {
  const own = courier?.delivery_cost_per_order;
  if (hasValue(own)) {
    const value = Number(own);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return Math.max(0, num(company?.delivery_cost_per_order));
}

/**
 * What the trip back costs. Companies bill a return at the delivery rate
 * unless they set their own return rate.
 */
export function returnLegCost(company = {}) {
  const own = company?.return_cost_per_order;
  if (hasValue(own)) {
    const value = Number(own);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return Math.max(0, num(company?.delivery_cost_per_order));
}

/**
 * Profit for a set of orders, returns and couriers.
 * Revenue is only counted on delivered orders: a shipment still on the road
 * has not earned its fee yet. A failed shipment earns nothing but still costs
 * the trip out and the trip back, exactly like a return.
 */
export function companyProfit({ orders = [], returns = [], couriers = [], company = {} } = {}) {
  const courierById = new Map((couriers || []).map((c) => [c?.id, c]));
  const delivered = (orders || []).filter((o) => o?.status === 'delivered');
  const failed = (orders || []).filter((o) => o?.status === 'failed');

  const revenue = delivered.reduce((sum, o) => sum + Math.max(0, num(o?.shipping_fee)), 0);
  const deliveryCost = delivered.reduce(
    (sum, o) => sum + courierDeliveryCost(courierById.get(o?.courier_id), company),
    0,
  );

  const back = returnLegCost(company);
  const failedCost = failed.reduce(
    (sum, o) => sum + courierDeliveryCost(courierById.get(o?.courier_id), company) + back,
    0,
  );
  const returnsCost = (returns || []).reduce(
    (sum, r) => sum + courierDeliveryCost(courierById.get(r?.courier_id), company) + back,
    0,
  );

  // A delivered shipment with no fee earns nothing while it still costs the
  // delivery: the merchant sees a loss they cannot explain. Count them so the
  // screen can say why instead of showing a red number out of nowhere.
  const missingShippingFee = delivered.filter((o) => !(Number(o?.shipping_fee) > 0)).length;

  const profitBeforeReturns = revenue - deliveryCost;
  const returnsTotal = failedCost + returnsCost;

  return {
    revenue: round2(revenue),
    deliveryCost: round2(deliveryCost),
    returnsCost: round2(returnsCost),
    failedCost: round2(failedCost),
    returnCost: round2(returnsTotal),
    profitBeforeReturns: round2(profitBeforeReturns),
    profitAfterReturns: round2(profitBeforeReturns - returnsTotal),
    profit: round2(profitBeforeReturns - returnsTotal),
    deliveredOrders: delivered.length,
    missingShippingFee,
    failedOrders: failed.length,
    returns: (returns || []).length,
    deliveryCostRate: Math.max(0, num(company?.delivery_cost_per_order)),
    returnLegCostRate: back,
    failedOrderCostRate: round2(back),
  };
}
