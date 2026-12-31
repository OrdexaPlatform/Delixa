/**
 * What the company actually keeps.
 *
 * The company charges the merchant a shipping fee and pays its couriers for
 * the deliveries they make. Until now the second half of that was nowhere, so
 * every "revenue" number on the platform was really gross income. This module
 * is the only place the profit is computed: shipping revenue minus delivery
 * cost minus the cost of failed and returned shipments.
 *
 * Costs default to zero, so a company that never enters them sees its profit
 * equal its revenue instead of a made-up number.
 */

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (value) => Math.round((num(value) + Number.EPSILON) * 100) / 100;

/** A courier's own rate wins over the company default; blank means "use the default". */
export function courierDeliveryCost(courier, company = {}) {
  const own = courier?.delivery_cost_per_order;
  if (own !== null && own !== undefined && String(own).trim() !== '') {
    const value = Number(own);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return Math.max(0, num(company?.delivery_cost_per_order));
}

/**
 * Profit for a set of orders, returns and couriers.
 * Revenue is only counted on delivered orders: a shipment still on the road
 * has not earned its fee yet.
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
  const failedRate = Math.max(0, num(company?.failed_order_cost));
  const returnCost = (failed.length + (returns || []).length) * failedRate;

  return {
    revenue: round2(revenue),
    deliveryCost: round2(deliveryCost),
    returnCost: round2(returnCost),
    profit: round2(revenue - deliveryCost - returnCost),
    deliveredOrders: delivered.length,
    failedOrders: failed.length,
    returns: (returns || []).length,
    deliveryCostRate: Math.max(0, num(company?.delivery_cost_per_order)),
    failedOrderCostRate: failedRate,
  };
}
