import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { safeFetchJson } from '../../utils/apiClient';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Loader2,
  Receipt,
  RefreshCw,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';

interface PaymentHistoryPageProps {
  navigate: (path: string) => void;
}

interface PaymentRequestRow {
  id: string;
  plan_code?: string | null;
  plan_name?: string | null;
  amount: number;
  currency?: string | null;
  billing_cycle?: string | null;
  payment_method?: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  rejection_reason?: string | null;
  created_at: string;
  reviewed_at?: string | null;
  has_proof?: boolean;
}

interface PaymentSummary {
  total_paid: number;
  approved_count: number;
  request_count: number;
  pending_count: number;
  rejected_count: number;
  currency: string;
  last_payment: { amount: number; currency: string; plan_name: string; paid_at: string } | null;
}

const AR_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

const pad = (n: number) => (n < 10 ? `0${n}` : String(n));

/** Date + time as ٣٠ ديسمبر ٢٠٢٦ — ٢:٤٠ م, with Latin digits for the clock. */
const arabicDateTime = (value?: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const hours24 = d.getHours();
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const suffix = hours24 < 12 ? 'ص' : 'م';
  return `${d.getDate()} ${AR_MONTHS[d.getMonth()]} ${d.getFullYear()} — ${hours12}:${pad(d.getMinutes())} ${suffix}`;
};

const money = (amount: number, currency = 'EGP') =>
  `${Number(amount || 0).toLocaleString('en-US')} ${currency === 'EGP' ? 'ج.م' : currency}`;

const cycleLabel = (cycle?: string | null) =>
  cycle === 'annual' ? 'سنوي' : cycle === 'monthly' ? 'شهري' : '—';

const methodLabel = (method?: string | null) =>
  method === 'vodafone_cash' ? 'فودافون كاش' : method === 'instapay' ? 'إنستاباي' : method || '—';

const STATUS_META: Record<string, { label: string; bg: string; color: string; icon: React.ElementType }> = {
  approved: { label: 'مقبول', bg: '#DCFCE7', color: '#15803D', icon: CheckCircle2 },
  pending: { label: 'قيد المراجعة', bg: '#FEF3C7', color: '#B45309', icon: Clock },
  rejected: { label: 'مرفوض', bg: '#FEE2E2', color: '#B91C1C', icon: XCircle },
};

const statusMeta = (status: string) =>
  STATUS_META[status] || { label: status || '—', bg: '#F1EDFF', color: '#6D4AFF', icon: Receipt };

/**
 * Company payment history (Rabeea, 2026-12-30): every payment request the
 * company filed, with its own transfer screenshot, the reviewer's decision and
 * the moment it was taken. Reads only the company's own rows — the super admin
 * keeps the platform-wide view.
 */
export const PaymentHistoryPage: React.FC<PaymentHistoryPageProps> = ({ navigate }) => {
  const { adminSession } = useAuth();
  const companyId = adminSession?.company?.id || '';

  const [rows, setRows] = useState<PaymentRequestRow[]>([]);
  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState<string | null>(null);

  const getToken = useCallback(async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const live = data?.session?.access_token;
      if (live) return live;
    } catch {
      /* fall through to the cached session */
    }
    return (adminSession as any)?.session?.access_token as string | undefined;
  }, [adminSession]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (token) {
        const { ok, data } = await safeFetchJson<any>('/api/company/payment-requests', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (ok && data?.success) {
          setRows(Array.isArray(data.requests) ? data.requests : []);
          setSummary(data.summary || null);
          return;
        }
      }

      // Fallback: read the company's own rows straight from the database.
      if (companyId) {
        const { data: direct, error: directError } = await supabase
          .from('payment_requests')
          .select('id, plan_code, plan_name, amount, currency, billing_cycle, payment_method, status, rejection_reason, created_at, reviewed_at, transfer_image_path')
          .eq('company_id', companyId)
          .order('created_at', { ascending: false })
          .limit(200);
        if (!directError && direct) {
          const mapped = direct.map((r: any) => ({
            ...r,
            has_proof: Boolean(r.transfer_image_path),
            transfer_image_path: undefined,
          }));
          setRows(mapped);
          const approved = mapped.filter((r: any) => r.status === 'approved');
          const last = approved
            .slice()
            .sort((a: any, b: any) =>
              new Date(b.reviewed_at || b.created_at).getTime() - new Date(a.reviewed_at || a.created_at).getTime())[0];
          setSummary({
            total_paid: approved.reduce((s: number, r: any) => s + Number(r.amount || 0), 0),
            approved_count: approved.length,
            request_count: mapped.length,
            pending_count: mapped.filter((r: any) => r.status === 'pending').length,
            rejected_count: mapped.filter((r: any) => r.status === 'rejected').length,
            currency: mapped[0]?.currency || 'EGP',
            last_payment: last
              ? { amount: Number(last.amount || 0), currency: last.currency || 'EGP', plan_name: last.plan_name || '', paid_at: last.reviewed_at || last.created_at }
              : null,
          });
          return;
        }
      }

      setError('تعذر تحميل سجل المدفوعات. جرب تحديث الصفحة.');
    } catch {
      setError('تعذر تحميل سجل المدفوعات. جرب تحديث الصفحة.');
    } finally {
      setLoading(false);
    }
  }, [companyId, getToken]);

  useEffect(() => {
    load();
  }, [load]);

  const openProof = async (row: PaymentRequestRow) => {
    if (!row.has_proof) {
      setError('الطلب ده من غير صورة تحويل.');
      return;
    }
    setProofLoading(row.id);
    setError(null);
    try {
      const token = await getToken();
      if (token) {
        const { ok, data } = await safeFetchJson<any>(`/api/company/payment-requests/${row.id}/proof`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (ok && data?.success && data.url) {
          setProofUrl(data.url);
          return;
        }
      }
      const { data: direct, error: directError } = await supabase.storage
        .from('payment-proofs')
        .createSignedUrl((row as any).transfer_image_path || '', 3600);
      if (!directError && direct?.signedUrl) {
        setProofUrl(direct.signedUrl);
        return;
      }
      setError('تعذر فتح صورة التحويل.');
    } finally {
      setProofLoading(null);
    }
  };

  const filtered = useMemo(
    () => (statusFilter === 'all' ? rows : rows.filter((r) => r.status === statusFilter)),
    [rows, statusFilter],
  );

  const currency = summary?.currency || 'EGP';
  const tiles = [
    { label: 'إجمالي المدفوع', value: money(summary?.total_paid || 0, currency), note: `${summary?.approved_count || 0} ${(summary?.approved_count || 0) === 1 ? 'دفعة مقبولة' : 'دفعات مقبولة'}` },
    { label: 'عدد الطلبات', value: String(summary?.request_count ?? rows.length), note: `${summary?.rejected_count || 0} ${(summary?.rejected_count || 0) === 1 ? 'طلب مرفوض' : 'طلبات مرفوضة'}` },
    { label: 'قيد المراجعة', value: String(summary?.pending_count || 0), note: summary?.pending_count ? 'بانتظار رد الإدارة' : 'مفيش طلبات معلقة' },
    { label: 'آخر دفعة', value: summary?.last_payment ? money(summary.last_payment.amount, summary.last_payment.currency) : '—', note: summary?.last_payment ? arabicDateTime(summary.last_payment.paid_at) : 'مفيش دفعات مقبولة بعد' },
  ];

  const filters: { key: typeof statusFilter; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'approved', label: 'مقبول' },
    { key: 'pending', label: 'قيد المراجعة' },
    { key: 'rejected', label: 'مرفوض' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <p className="text-xs text-slate-500">كل طلبات الدفع اللي شركتك بعتتها، وحالة كل طلب ووقت الرد عليه.</p>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          تحديث
        </button>
      </div>

      <div className="d3-tiles" style={{ marginTop: 0 }}>
        {tiles.map((tile) => (
          <div className="d3-tile" key={tile.label}>
            <span>{tile.label}</span>
            <b>{tile.value}</b>
            <i>{tile.note}</i>
          </div>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="flex items-center gap-2 flex-nowrap overflow-x-auto px-4 py-3 border-b border-slate-100">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold border transition ${
                statusFilter === f.key
                  ? 'bg-[#6D4AFF] border-[#6D4AFF] text-white'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              {f.label}
            </button>
          ))}
          <span className="ms-auto shrink-0 whitespace-nowrap text-[11px] text-slate-400">{filtered.length} طلب</span>
        </div>

        {loading && rows.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> جاري تحميل المدفوعات...
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-14 text-center px-6">
            <Wallet className="w-7 h-7 text-slate-300" />
            <div className="text-sm font-bold text-slate-700">مفيش طلبات دفع في القسم ده</div>
            <button
              type="button"
              onClick={() => navigate('/subscription')}
              className="mt-1 rounded-xl bg-[#6D4AFF] px-3 py-2 text-xs font-bold text-white"
            >
              اختيار باقة والدفع
            </button>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-[#FAF8FF] text-[#6B6485]">
                    <th className="px-4 py-3 font-bold">تاريخ ووقت الطلب</th>
                    <th className="px-4 py-3 font-bold">الباقة</th>
                    <th className="px-4 py-3 font-bold">المبلغ</th>
                    <th className="px-4 py-3 font-bold">طريقة الدفع</th>
                    <th className="px-4 py-3 font-bold">الحالة</th>
                    <th className="px-4 py-3 font-bold">وقت الموافقة / الرفض</th>
                    <th className="px-4 py-3 font-bold">صورة التحويل</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => {
                    const meta = statusMeta(row.status);
                    const Icon = meta.icon;
                    return (
                      <tr key={row.id} className="border-t border-[#F4F1FC]">
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{arabicDateTime(row.created_at)}</td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{row.plan_name || '—'}</div>
                          <div className="text-[10.5px] text-slate-400">{cycleLabel(row.billing_cycle)}</div>
                        </td>
                        <td className="px-4 py-3 font-black text-slate-900 whitespace-nowrap">{money(row.amount, row.currency || currency)}</td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{methodLabel(row.payment_method)}</td>
                        <td className="px-4 py-3">
                          <span
                            className="d3-chip inline-flex items-center gap-1"
                            style={{ background: meta.bg, color: meta.color }}
                          >
                            <Icon className="w-3 h-3" /> {meta.label}
                          </span>
                          {row.status === 'rejected' && row.rejection_reason && (
                            <div className="text-[10.5px] text-rose-600 mt-1">{row.rejection_reason}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {row.status === 'pending' ? <span className="text-slate-400">بانتظار المراجعة</span> : arabicDateTime(row.reviewed_at)}
                        </td>
                        <td className="px-4 py-3">
                          {row.has_proof ? (
                            <button
                              type="button"
                              onClick={() => openProof(row)}
                              disabled={proofLoading === row.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 disabled:opacity-60"
                            >
                              {proofLoading === row.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImageIcon className="w-3 h-3" />}
                              عرض
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-[#F4F1FC]">
              {filtered.map((row) => {
                const meta = statusMeta(row.status);
                const Icon = meta.icon;
                return (
                  <div key={row.id} className="px-4 py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">{row.plan_name || '—'}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{arabicDateTime(row.created_at)}</div>
                      </div>
                      <div className="text-left shrink-0">
                        <div className="font-black text-sm text-slate-900">{money(row.amount, row.currency || currency)}</div>
                        <span
                          className="d3-chip inline-flex items-center gap-1 mt-1"
                          style={{ background: meta.bg, color: meta.color }}
                        >
                          <Icon className="w-3 h-3" /> {meta.label}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>{methodLabel(row.payment_method)} · {cycleLabel(row.billing_cycle)}</span>
                      {row.has_proof && (
                        <button
                          type="button"
                          onClick={() => openProof(row)}
                          disabled={proofLoading === row.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 font-bold text-slate-700 disabled:opacity-60"
                        >
                          {proofLoading === row.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImageIcon className="w-3 h-3" />}
                          صورة التحويل
                        </button>
                      )}
                    </div>
                    {row.status !== 'pending' && (
                      <div className="text-[11px] text-slate-500">
                        {row.status === 'approved' ? 'تمت الموافقة: ' : 'تم الرفض: '}
                        {arabicDateTime(row.reviewed_at)}
                      </div>
                    )}
                    {row.status === 'rejected' && row.rejection_reason && (
                      <div className="text-[11px] text-rose-600">السبب: {row.rejection_reason}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {proofUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setProofUrl(null)}
        >
          <div className="relative max-h-full max-w-2xl overflow-auto rounded-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setProofUrl(null)}
              className="absolute top-2 left-2 rounded-lg bg-white/90 p-1.5 text-slate-700 shadow"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={proofUrl} alt="صورة التحويل" className="max-h-[75vh] w-auto rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentHistoryPage;
