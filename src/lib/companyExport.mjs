/**
 * One file with everything a company owns.
 *
 * A company that wants to leave, or just keep its own backup, should not have
 * to click six exports and stitch them together. This assembles the whole
 * account in one document: the orders, the couriers, the merchants, the
 * settlements, the merchant ledger and the returns, with counts so the file
 * says what it contains without being opened.
 *
 * The data is passed in already fetched: this module only shapes it, so the
 * same shape is used by the API and can be tested without a database.
 */
export function buildCompanyExport({
  company = {},
  orders = [],
  couriers = [],
  merchants = [],
  settlements = [],
  ledger = [],
  returns = [],
  generatedAt = new Date(),
} = {}) {
  const list = (value) => (Array.isArray(value) ? value : []);
  const sections = {
    orders: list(orders),
    couriers: list(couriers),
    merchants: list(merchants),
    settlements: list(settlements),
    ledger: list(ledger),
    returns: list(returns),
  };

  const counts = Object.fromEntries(
    Object.entries(sections).map(([key, rows]) => [key, rows.length]),
  );

  return {
    format: 'delixa-company-export',
    version: 1,
    generated_at: new Date(generatedAt).toISOString(),
    company: {
      id: company?.id ?? null,
      name: company?.name ?? null,
      account_code: company?.account_code ?? null,
      plan_name: company?.plan_name ?? null,
      subscription_end_date: company?.subscription_end_date ?? null,
    },
    counts,
    ...sections,
  };
}

/** A filename a person can recognize in their downloads folder. */
export function companyExportFilename(company = {}, generatedAt = new Date()) {
  const stamp = new Date(generatedAt).toISOString().slice(0, 10);
  const safe = String(company?.name || company?.account_code || 'delixa')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '-')
    .trim()
    .slice(0, 40) || 'delixa';
  return `delixa-${safe}-${stamp}.json`;
}
