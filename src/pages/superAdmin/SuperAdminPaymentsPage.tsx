import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RotateCcw,
  DollarSign,
  Receipt,
  Loader2,
  Image as ImageIcon,
  X,
  ThumbsUp,
  ThumbsDown
} from 'lucide-react';
import { useSuperAdmin } from '../../contexts/SuperAdminContext';
import { PlatformPayment } from '../../types';
import { safeFetchJson } from '../../utils/apiClient';

interface SuperAdminPaymentsPageProps {
  onNavigate: (path: string) => void;
}

export const SuperAdminPaymentsPage: React.FC<SuperAdminPaymentsPageProps> = ({ onNavigate }) => {
  const { token, hasPermission } = useSuperAdmin();
  const [payments, setPayments] = useState<PlatformPayment[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Manual Payment Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [companies, setCompanies] = useState<any[]>([]);
  const [form, setForm] = useState({
    company_id: '',
    plan_name: 'اشتراك شهري',
    amount: 999,
    currency: 'EGP',
    payment_method: 'instapay' as any,
    transaction_id: '',
    status: 'paid' as any,
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // --- Manual payment requests (company files, super admin approves) ---
  const [requests, setRequests] = useState<any[]>([]);
  const [requestCounts, setRequestCounts] = useState<any>(null);
  const [revenue, setRevenue] = useState<any>(null);
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestStatus, setRequestStatus] = useState('pending');
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState<string | null>(null);
  const [rejectFor, setRejectFor] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actingId, setActingId] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  const fetchRequests = async (status = requestStatus) => {
    setRequestsLoading(true);
    try {
      const { ok, data } = await safeFetchJson<any>(`/api/super-admin/payment-requests?status=${status}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (ok && data?.success) {
        setRequests(data.requests || []);
        setRequestCounts(data.counts || null);
        setRevenue(data.revenue || null);
      } else {
        setRequestError(data?.error || 'تعذر تحميل طلبات الدفع');
      }
    } finally {
      setRequestsLoading(false);
    }
  };

  const openProof = async (requestId: string) => {
    setProofLoading(requestId);
    setRequestError(null);
    try {
      const { ok, data } = await safeFetchJson<any>(`/api/super-admin/payment-requests/${requestId}/proof`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (ok && data?.success) setProofUrl(data.url);
      else setRequestError(data?.error || 'تعذر فتح صورة التحويل');
    } finally {
      setProofLoading(null);
    }
  };

  const approveRequest = async (requestId: string) => {
    setActingId(requestId);
    setRequestError(null);
    try {
      const { ok, data } = await safeFetchJson<any>(`/api/super-admin/payment-requests/${requestId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!ok || !data?.success) setRequestError(data?.error || 'تعذر تأكيد الدفع');
      await fetchRequests();
      await fetchPayments();
    } finally {
      setActingId(null);
    }
  };

  const rejectRequest = async () => {
    if (!rejectFor) return;
    if (rejectReason.trim().length < 3) {
      setRequestError('اكتب سبب الرفض');
      return;
    }
    setActingId(rejectFor.id);
    setRequestError(null);
    try {
      const { ok, data } = await safeFetchJson<any>(`/api/super-admin/payment-requests/${rejectFor.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      if (!ok || !data?.success) {
        setRequestError(data?.error || 'تعذر رفض الطلب');
        return;
      }
      setRejectFor(null);
      setRejectReason('');
      await fetchRequests();
    } finally {
      setActingId(null);
    }
  };

  const fetchPayments = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [payRes, compRes] = await Promise.all([
        safeFetchJson<any>('/api/super-admin/payments', { headers: { Authorization: `Bearer ${token}` } }),
        safeFetchJson<any>('/api/super-admin/companies', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (payRes.ok && payRes.data?.success) {
        setPayments(payRes.data.payments || []);
        setSummary(payRes.data.summary || null);
      }

      if (compRes.ok && compRes.data?.success) {
        setCompanies(compRes.data.companies || []);
        if (compRes.data.companies?.length > 0 && !form.company_id) {
          setForm(f => ({ ...f, company_id: compRes.data.companies[0].id }));
        }
      }
    } catch (err) {
      console.error('Failed to load payments:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPayments();
    fetchRequests('pending');
  }, [token]);

  useEffect(() => {
    if (token) fetchRequests(requestStatus);
  }, [requestStatus]);

  const filteredPayments = payments.filter(p => {
    const matchesSearch =
      p.payment_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.company_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.transaction_id?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.company_id || !form.amount) {
      setFormError('يرجى اختيار الشركة وإدخال المبلغ');
      return;
    }

    setSubmitting(true);
    setFormError(null);

    try {
      const { ok, data, error } = await safeFetchJson<any>('/api/super-admin/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });

      if (ok && data?.success) {
        setIsModalOpen(false);
        await fetchPayments();
      } else {
        setFormError(data?.error || error || 'فشل تسجيل الدفعة');
      }
    } catch (err: any) {
      setFormError(err.message || 'حدث خطأ في الخادم');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="super-admin-payments-view" className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xl">
        <div>
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-emerald-600" />
            <h1 className="text-xl font-black text-slate-900">إدارة المدفوعات وإيرادات المنصة</h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            توثيق المعاملات المالية، الاشتراكات، وبوابات الدفع (InstaPay, Vodafone Cash, Paymob, Stripe)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => fetchPayments(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>

          {hasPermission('payments.edit') && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-900 rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/30 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>تسجيل دفعة يدوية</span>
            </button>
          )}
        </div>
      </div>

      {/* Manual payment requests */}
      <div id="payment-requests-panel" className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-amber-600" />
              <h2 className="text-lg font-black text-slate-900">طلبات الدفع</h2>
              {requestCounts?.pending > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[11px] font-black">
                  {requestCounts.pending} بانتظار المراجعة
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              كل طلب جاي بكود الحساب والباقة والمبلغ وطريقة الدفع وصورة التحويل. التأكيد بيفتح المميزات ويحسب مدة الاشتراك.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={requestStatus}
              onChange={(e) => setRequestStatus(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-700 rounded-xl px-3 py-2 text-xs font-semibold outline-hidden"
            >
              <option value="pending">بانتظار الدفع</option>
              <option value="approved">مؤكدة</option>
              <option value="rejected">مرفوضة</option>
              <option value="all">الكل</option>
            </select>
            <button
              onClick={() => fetchRequests()}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${requestsLoading ? 'animate-spin' : ''}`} /> تحديث
            </button>
          </div>
        </div>

        {requestError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl p-2.5">{requestError}</div>
        )}

        {requestsLoading ? (
          <div className="flex items-center justify-center py-8 text-slate-500 gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" /> جاري تحميل الطلبات...
          </div>
        ) : requests.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500">لا توجد طلبات في هذه الحالة.</div>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <div key={r.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50/60">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1.5 text-xs flex-1">
                    <div>
                      <span className="text-slate-500">الشركة: </span>
                      <span className="font-bold text-slate-900">{r.company?.name || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">كود الحساب: </span>
                      <span className="font-mono font-bold text-slate-900" dir="ltr">{r.account_code}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">الباقة: </span>
                      <span className="font-bold text-slate-900">{r.plan_name}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">المبلغ: </span>
                      <span className="font-bold text-slate-900">{Number(r.amount).toLocaleString('en-US')} {r.currency}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">طريقة الدفع: </span>
                      <span className="font-bold text-slate-900">{r.payment_method === 'vodafone_cash' ? 'فودافون كاش' : 'إنستاباي'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">تاريخ الطلب: </span>
                      <span className="text-slate-700">{new Date(r.created_at).toLocaleString('ar-EG')}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">{r.status === 'approved' ? 'تاريخ التأكيد: ' : r.status === 'rejected' ? 'تاريخ الرفض: ' : 'الحالة: '}</span>
                      <span className="text-slate-700">
                        {r.reviewed_at ? new Date(r.reviewed_at).toLocaleString('ar-EG') : 'بانتظار المراجعة'}
                      </span>
                    </div>
                    {r.rejection_reason && (
                      <div className="col-span-2 sm:col-span-3">
                        <span className="text-slate-500">سبب الرفض: </span>
                        <span className="text-rose-600 font-bold">{r.rejection_reason}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => openProof(r.id)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:border-blue-300"
                    >
                      {proofLoading === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                      صورة التحويل
                    </button>

                    {r.status === 'pending' && (
                      <>
                        <button
                          onClick={() => approveRequest(r.id)}
                          disabled={actingId === r.id}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-60"
                        >
                          {actingId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ThumbsUp className="w-3.5 h-3.5" />}
                          تم الدفع
                        </button>
                        <button
                          onClick={() => { setRejectFor(r); setRejectReason(''); setRequestError(null); }}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" /> مرفوض
                        </button>
                      </>
                    )}

                    {r.status === 'approved' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                        <CheckCircle2 className="w-3.5 h-3.5" /> تم التأكيد
                      </span>
                    )}
                    {r.status === 'rejected' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600">
                        <AlertTriangle className="w-3.5 h-3.5" /> مرفوض
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Revenue Summary Cards — approved payment requests only */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-lg">
          <span className="text-xs font-bold text-slate-500">إجمالي الإيرادات المؤكدة</span>
          <div className="mt-2 text-2xl font-black text-emerald-600">
            {Number(revenue?.total || 0).toLocaleString('en-US')} <span className="text-xs text-slate-500">ج.م</span>
          </div>
          <span className="text-[11px] text-slate-500">{Number(revenue?.approvedCount || 0)} طلب مؤكد</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-lg">
          <span className="text-xs font-bold text-slate-500">إيرادات هذا الشهر</span>
          <div className="mt-2 text-2xl font-black text-slate-900">
            {Number(revenue?.thisMonth || 0).toLocaleString('en-US')} <span className="text-xs text-slate-500">ج.م</span>
          </div>
          <span className="text-[11px] text-slate-500">من الطلبات المؤكدة فقط</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-lg">
          <span className="text-xs font-bold text-slate-500">إيرادات اليوم</span>
          <div className="mt-2 text-2xl font-black text-blue-600">
            {Number(revenue?.today || 0).toLocaleString('en-US')} <span className="text-xs text-slate-500">ج.م</span>
          </div>
          <span className="text-[11px] text-slate-500">الطلبات المرفوضة لا تُحسب</span>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث برقم الدفعة، الشركة، أو المعاملة..."
            className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl py-2 pr-10 pl-4 text-xs text-slate-900 placeholder-slate-500 outline-hidden transition"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-50 border border-slate-200 text-slate-700 rounded-xl px-3 py-2 text-xs font-semibold outline-hidden focus:border-emerald-500 w-full sm:w-auto"
        >
          <option value="all">كافة الحالات</option>
          <option value="paid">مدفوعة بنجاح (Paid)</option>
          <option value="pending">معلقة (Pending)</option>
          <option value="refunded">مسترجعة (Refunded)</option>
          <option value="failed">فاشلة (Failed)</option>
        </select>
      </div>

      {/* Payments Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-16 text-slate-500 gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
            <span className="text-xs font-semibold">جاري جلب سجل المدفوعات...</span>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div className="text-center p-16 text-slate-500 text-xs">لا توجد دفعات مسجلة مطابقة</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">رقم الدفعة</th>
                  <th className="py-3.5 px-4">الشركة</th>
                  <th className="py-3.5 px-4">الباقة / الوصف</th>
                  <th className="py-3.5 px-4">المبلغ</th>
                  <th className="py-3.5 px-4">طريقة الدفع</th>
                  <th className="py-3.5 px-4">الحالة</th>
                  <th className="py-3.5 px-4">التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-100/40">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{p.payment_number}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700">
                      <button
                        onClick={() => onNavigate(`/super-admin/companies/${p.company_id}`)}
                        className="hover:underline text-blue-600 text-right"
                      >
                        {p.company_name}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{p.plan_name}</td>
                    <td className="py-3.5 px-4 font-bold text-emerald-600 text-sm">
                      {p.amount.toLocaleString()} {p.currency || 'EGP'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {p.payment_method}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-xl text-[11px] font-bold ${
                          p.status === 'paid'
                            ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                            : p.status === 'pending'
                            ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                            : 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                        }`}
                      >
                        {p.status === 'paid' ? 'مدفوعة' : p.status === 'pending' ? 'معلقة' : p.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {new Date(p.payment_date).toLocaleDateString('ar-EG')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Payment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50/80 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">تسجيل دفعة اشتراك يدوية</h3>

            {formError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs rounded-xl">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreatePayment} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-500 font-bold mb-1">الشركة</label>
                <select
                  value={form.company_id}
                  onChange={(e) => setForm({ ...form, company_id: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 outline-hidden focus:border-emerald-500"
                  required
                >
                  <option value="">اختر الشركة...</option>
                  {companies.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 font-bold mb-1">المبلغ</label>
                  <input
                    type="number"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 outline-hidden focus:border-emerald-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">طريقة الدفع</label>
                  <select
                    value={form.payment_method}
                    onChange={(e) => setForm({ ...form, payment_method: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 outline-hidden focus:border-emerald-500"
                  >
                    <option value="instapay">InstaPay</option>
                    <option value="vodafone_cash">فودافون كاش</option>
                    <option value="fawry">فوري (Fawry)</option>
                    <option value="card">بطاقة بنكية (Card)</option>
                    <option value="bank_transfer">تحويل بنكي</option>
                    <option value="cash">نقداً</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-500 font-bold mb-1">رقم المعاملة / المرجع (اختياري)</label>
                <input
                  type="text"
                  value={form.transaction_id}
                  onChange={(e) => setForm({ ...form, transaction_id: e.target.value })}
                  placeholder="مثال: TXN-984210"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 outline-hidden"
                />
              </div>

              <div>
                <label className="block text-slate-500 font-bold mb-1">ملاحظات</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-200 transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-900 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>حفظ الدفعة</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer screenshot preview */}
      {proofUrl && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4" onClick={() => setProofUrl(null)}>
          <div className="bg-white rounded-2xl p-3 max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700">صورة التحويل</span>
              <button onClick={() => setProofUrl(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4 text-slate-600" />
              </button>
            </div>
            <img src={proofUrl} alt="صورة التحويل" className="w-full max-h-[70vh] object-contain rounded-xl border border-slate-200" />
          </div>
        </div>
      )}

      {/* Reject with reason */}
      {rejectFor && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 w-full max-w-md space-y-3">
            <h3 className="text-sm font-black text-slate-900">رفض طلب {rejectFor.account_code}</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              placeholder="سبب الرفض (بيظهر للشركة)"
              className="w-full rounded-xl border border-slate-200 p-3 text-xs outline-hidden focus:border-rose-400"
            />
            <div className="flex gap-2">
              <button
                onClick={rejectRequest}
                disabled={actingId === rejectFor.id}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-60"
              >
                {actingId === rejectFor.id ? 'جاري الرفض...' : 'تأكيد الرفض'}
              </button>
              <button
                onClick={() => setRejectFor(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
