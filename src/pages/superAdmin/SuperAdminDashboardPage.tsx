import React, { useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useSuperAdmin } from '../../contexts/SuperAdminContext';
import { safeFetchJson } from '../../utils/apiClient';

interface SuperAdminDashboardPageProps {
  onNavigate: (path: string) => void;
}

const money = (value: number) => Math.round(Number(value) || 0).toLocaleString('en-US');

const shortDate = (value?: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const methodLabel = (method?: string) => {
  switch (method) {
    case 'instapay': return 'إنستاباي';
    case 'vodafone_cash': return 'فودافون كاش';
    case 'bank_transfer': return 'تحويل بنكي';
    case 'card': return 'بطاقة بنكية';
    case 'wallet': return 'محفظة إلكترونية';
    case 'cash': return 'نقدي';
    default: return method || '—';
  }
};

const statusPill = (status: string) => {
  if (status === 'approved') return <span className="pill p-pos">تم التحويل</span>;
  if (status === 'rejected') return <span className="pill p-neg">مرفوض</span>;
  return <span className="pill p-warn">بانتظار المراجعة</span>;
};

/**
 * Admin overview in design direction A (Rabeea, 2026-12-30): KPI row, revenue
 * chart with the collection split, then a dense payment-request table that
 * becomes list rows on the phone.
 */
export const SuperAdminDashboardPage: React.FC<SuperAdminDashboardPageProps> = ({ onNavigate }) => {
  const { token, admin } = useSuperAdmin();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [charts, setCharts] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [requestCounts, setRequestCounts] = useState<any>(null);
  const [range, setRange] = useState<'today' | 'month' | 'quarter'>('month');

  const load = async () => {
    try {
      const [statsRes, paymentsRes, requestsRes] = await Promise.all([
        safeFetchJson<any>('/api/super-admin/dashboard/stats', { headers: { Authorization: `Bearer ${token}` } }),
        safeFetchJson<any>('/api/super-admin/payments', { headers: { Authorization: `Bearer ${token}` } }),
        safeFetchJson<any>('/api/super-admin/payment-requests?status=all', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (statsRes.ok && statsRes.data?.success) {
        setStats(statsRes.data.stats);
        setCharts(statsRes.data.charts);
      }
      if (paymentsRes.ok && paymentsRes.data?.success) setPayments(paymentsRes.data.payments || []);
      if (requestsRes.ok && requestsRes.data?.success) {
        setRequests(requestsRes.data.requests || []);
        setRequestCounts(requestsRes.data.counts || null);
      }
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [token]);

  const daily = charts?.daily || [];
  const chartData = useMemo(() => {
    if (range === 'today') return daily.slice(-1);
    if (range === 'quarter') return (charts?.monthly || []).slice(-3);
    return daily;
  }, [charts, daily, range]);

  const methodTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    payments.filter((p) => p.status === 'paid').forEach((p) => {
      const key = p.payment_method || 'other';
      totals[key] = (totals[key] || 0) + (Number(p.amount) || 0);
    });
    const sum = Object.values(totals).reduce((a, b) => a + b, 0);
    return { totals, sum, count: payments.filter((p) => p.status === 'paid').length };
  }, [payments]);

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const pendingValue = pendingRequests.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const avgWaitHours = useMemo(() => {
    if (!pendingRequests.length) return null;
    const now = Date.now();
    const total = pendingRequests.reduce((sum, r) => sum + (now - new Date(r.created_at).getTime()), 0);
    return Math.round((total / pendingRequests.length / 3600000) * 10) / 10;
  }, [pendingRequests]);

  const latestRequests = useMemo(
    () => [...requests].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 6),
    [requests]
  );

  const chartTotal = chartData.reduce((sum, d: any) => sum + (Number(d.revenue) || 0), 0);
  const revenueLabel = range === 'today' ? 'إيرادات اليوم' : range === 'quarter' ? 'إيرادات آخر ٣ شهور' : 'إيرادات هذا الشهر';
  const revenueValue = range === 'today' ? stats?.revenueToday : stats?.revenueThisMonth;

  if (loading) {
    return <div className="sub">جاري تحميل الإحصائيات…</div>;
  }

  const today = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <div className="head-row">
        <div>
          <div className="h1">أهلًا {(admin?.full_name || 'ربيع').replace(/\s*\(.*\)\s*/g, '').trim()}، إليك ملخص اليوم</div>
          <div className="sub">{today} · تحديث الآن</div>
        </div>
        <div className="seg">
          {([['today', 'اليوم'], ['month', 'هذا الشهر'], ['quarter', 'الربع']] as const).map(([key, label]) => (
            <span key={key} className={range === key ? 'on' : ''} onClick={() => setRange(key)}>{label}</span>
          ))}
        </div>
        <button className="btn" onClick={() => onNavigate('/super-admin/payments')}>
          <svg viewBox="0 0 16 16"><path d="M8 2.5v8M4.5 7 8 10.5 11.5 7" /><path d="M2.5 13.5h11" /></svg>
          تصدير
        </button>
        <button className="btn primary" onClick={() => onNavigate('/super-admin/payments')}>
          <svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10" /></svg>
          طلب دفع جديد
        </button>
      </div>

      <section className="kpis">
        <div className="kpi">
          <div className="kpi-l">{revenueLabel}</div>
          <div className="kpi-v num">{money(revenueValue ?? stats?.totalRevenue ?? 0)}<small>ج.م</small></div>
          <div className="kpi-f">إجمالي المسجل {money(stats?.totalRevenue || 0)} ج.م</div>
        </div>
        <div className="kpi">
          <div className="kpi-l">طلبات دفع معلقة</div>
          <div className="kpi-v num">{money(requestCounts?.pending ?? pendingRequests.length)}</div>
          <div className="kpi-f">بقيمة <b className="num" style={{ color: 'var(--text)', fontWeight: 600 }}>{money(pendingValue)} ج.م</b> بانتظار المراجعة</div>
        </div>
        <div className="kpi">
          <div className="kpi-l">شركات نشطة</div>
          <div className="kpi-v num">{money(stats?.activeCompanies || 0)}</div>
          <div className="kpi-f">{money(stats?.totalCompanies || 0)} شركة على المنصة</div>
        </div>
        <div className="kpi">
          <div className="kpi-l">شحنات اليوم</div>
          <div className="kpi-v num">{money(stats?.ordersToday || 0)}</div>
          <div className="kpi-f">{money(stats?.totalOrders || 0)} شحنة إجمالًا</div>
        </div>
      </section>

      <section className="mid">
        <div className="card chart">
          <div className="card-h">
            <div className="card-t">الإيرادات {range === 'today' ? 'اليوم' : range === 'quarter' ? 'آخر ٣ شهور' : 'آخر ٣٠ يومًا'}</div>
            <div className="card-s num">{money(chartTotal)} ج.م</div>
            <a className="link" href="/super-admin/analytics" onClick={(e) => { e.preventDefault(); onNavigate('/super-admin/analytics'); }}>تقرير كامل</a>
          </div>
          <div style={{ height: 110, marginTop: 6 }} dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="dxaRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2A5BD7" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#2A5BD7" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" hide />
                <YAxis hide />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #E6E8EE', fontSize: 11, fontFamily: 'Noto Sans Arabic' }}
                  formatter={(value: any) => [`${money(Number(value))} ج.م`, 'الإيرادات']}
                />
                <Area type="monotone" dataKey="revenue" stroke="#2A5BD7" strokeWidth={2} fill="url(#dxaRev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="axis">
            <span>{chartData[0]?.label || ''}</span>
            <span>{chartData[Math.floor(chartData.length / 2)]?.label || ''}</span>
            <span>{chartData[chartData.length - 1]?.label || ''}</span>
          </div>
        </div>

        <div className="card">
          <div className="card-h">
            <div className="card-t">طرق التحصيل</div>
            <div className="card-s">المدفوعات المسجلة</div>
          </div>
          <div className="mix">
            {Object.keys(methodTotals.totals).length === 0 && <div className="card-s">لا توجد مدفوعات مسجلة بعد.</div>}
            {Object.entries(methodTotals.totals)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 4)
              .map(([method, value]) => {
                const pct = methodTotals.sum > 0 ? Math.round((value / methodTotals.sum) * 100) : 0;
                return (
                  <div key={method}>
                    <div className="mix-l"><span>{methodLabel(method)}</span><b className="num">{pct}%</b></div>
                    <div className="bar"><i style={{ width: `${Math.max(3, pct)}%` }} /></div>
                  </div>
                );
              })}
          </div>
          <div style={{ borderTop: '1px solid var(--line-2)', padding: '5px 16px 6px' }}>
            <div className="mix-l" style={{ marginBottom: 6 }}>
              <span>متوسط قيمة الدفعة</span>
              <b className="num">{money(methodTotals.sum / Math.max(1, methodTotals.count))} ج.م</b>
            </div>
            <div className="mix-l">
              <span>متوسط انتظار الطلبات</span>
              <b className="num">{avgWaitHours === null ? '—' : `${avgWaitHours} ساعة`}</b>
            </div>
          </div>
        </div>
      </section>

      <div className="card table-card">
        <div className="card-h" style={{ paddingBottom: 8 }}>
          <div className="card-t">أحدث طلبات الدفع</div>
          <div className="card-s num">{requestCounts?.pending ?? pendingRequests.length} طلبًا معلقًا</div>
          <a className="link" href="/super-admin/payments" onClick={(e) => { e.preventDefault(); onNavigate('/super-admin/payments'); }}>عرض الكل</a>
        </div>

        <div className="dxa-d-only" style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>الشركة</th>
                <th>المبلغ</th>
                <th>طريقة الدفع</th>
                <th>التاريخ</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {latestRequests.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)' }}>لا توجد طلبات دفع بعد.</td></tr>
              )}
              {latestRequests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="co">
                      <div className="co-i">{(r.company?.name || '?').slice(0, 2)}</div>
                      <div>
                        <div className="co-n">{r.company?.name || '—'}</div>
                        <div className="co-d num">{r.account_code}</div>
                      </div>
                    </div>
                  </td>
                  <td className="num" style={{ fontWeight: 600 }}>{money(r.amount)} ج.م</td>
                  <td className="muted">{methodLabel(r.payment_method)}</td>
                  <td className="muted num">{shortDate(r.created_at)}</td>
                  <td>{statusPill(r.status)}</td>
                  <td>
                    <button className="btn" style={{ height: 26, padding: '0 9px', fontSize: 11.5 }} onClick={() => onNavigate('/super-admin/payments')}>
                      مراجعة
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="dxa-m-only">
          {latestRequests.map((r) => (
            <button
              key={r.id}
              className="mi"
              style={{ width: '100%', background: 'none', border: 0, textAlign: 'start' }}
              onClick={() => onNavigate('/super-admin/payments')}
            >
              <span className="ci">{(r.company?.name || '?').slice(0, 2)}</span>
              <span style={{ minWidth: 0 }}>
                <span className="mi-n" style={{ display: 'block' }}>{r.company?.name || '—'}</span>
                <span className="mi-d">{methodLabel(r.payment_method)} · {shortDate(r.created_at)}</span>
              </span>
              <span className="mi-v">
                <b className="num">{money(r.amount)} ج.م</b>
                {statusPill(r.status)}
              </span>
            </button>
          ))}
        </div>

        <div className="tfoot">
          <span>عرض {latestRequests.length} من {requests.length} طلبًا</span>
          <span className="num">إجمالي المعلّق: {money(pendingValue)} ج.م</span>
        </div>
      </div>
    </>
  );
};

export default SuperAdminDashboardPage;
