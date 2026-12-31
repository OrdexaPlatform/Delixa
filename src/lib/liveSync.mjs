/**
 * Live order sync.
 *
 * Supabase Realtime only delivers changes for tables that are part of the
 * `supabase_realtime` publication; when it is not enabled (or the socket
 * drops) the UI must still refresh. `orderDeltaQuery` builds the cheap
 * delta query used by the fallback: only rows changed since the last sync.
 */
export function orderDeltaQuery(companyId, sinceIso) {
  if (!companyId) return null;
  const since = encodeURIComponent(sinceIso || new Date(0).toISOString());
  return `orders?select=id,status,updated_at,courier_id&company_id=eq.${companyId}&updated_at=gt.${since}&order=updated_at.asc&limit=100`;
}

/** True when a delta response contains rows the UI has not seen yet. */
export function hasFreshRows(rows, sinceIso) {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  const since = new Date(sinceIso || 0).getTime();
  return rows.some((r) => new Date(r?.updated_at || 0).getTime() > since);
}
