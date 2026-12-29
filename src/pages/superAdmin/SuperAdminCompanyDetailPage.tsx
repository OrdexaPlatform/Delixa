import React, { useState, useEffect } from 'react';
import {
  Building2,
  ArrowRight,
  Shield,
  Layers,
  Users,
  Store,
  Package,
  CreditCard,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Radio,
  Plus,
  Loader2,
  RefreshCw
} from 'lucide-react';
import { useSuperAdmin } from '../../contexts/SuperAdminContext';
import { safeFetchJson } from '../../utils/apiClient';

interface SuperAdminCompanyDetailPageProps {
  companyId: string;
  onNavigate: (path: string) => void;
}

export const SuperAdminCompanyDetailPage: React.FC<SuperAdminCompanyDetailPageProps> = ({
  companyId,
  onNavigate,
}) => {
  const { token, hasPermission } = useSuperAdmin();
  const [company, setCompany] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'couriers' | 'merchants' | 'orders' | 'payments' | 'logs'>('overview');

  // Actions
  const [extensionDays, setExtensionDays] = useState<number>(30);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Manual payment / custom subscription form
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: 6900,
    planCode: 'semi_annual',
    planName: 'باقة 6 شهور',
    extensionDays: 180,
    paymentMethod: 'instapay',
    receiptNumber: '',
    notes: '',
  });

  const fetchCompanyDetails = async () => {
    try {
      const { ok, data } = await safeFetchJson<any>(`/api/super-admin/companies/${companyId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (ok && data?.success) {
        setCompany(data.company);
      }
    } catch (err) {
      console.error('Failed to load company details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanyDetails();
  }, [companyId, token]);

  const handleStatusToggle = async (targetStatus: 'active' | 'suspended') => {
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const { ok, data, error } = await safeFetchJson<any>(`/api/super-admin/companies/${companyId}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: targetStatus,
          reason: targetStatus === 'suspended' ? 'إيقاف يدوي من قبل Super Admin' : 'إعادة تفعيل من قبل Super Admin',
        }),
      });

      if (ok && data?.success) {
        setActionSuccess(`تم ${targetStatus === 'active' ? 'تفعيل' : 'إيقاف'} الشركة بنجاح`);
        await fetchCompanyDetails();
      } else {
        setActionError(data?.error || error || 'فشل تنفيذ الإجراء');
      }
    } catch (err: any) {
      setActionError(err.message || 'حدث خطأ في الخادم');
    } finally {
      setActionLoading(false);
    }
  };

  const handleModifyDays = async (deltaDays: number) => {
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const payload = deltaDays > 0 ? { daysToAdd: deltaDays } : { daysToDeduct: Math.abs(deltaDays) };
      const { ok, data, error } = await safeFetchJson<any>(`/api/super-admin/companies/${companyId}/subscription`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (ok && data?.success) {
        setActionSuccess(deltaDays > 0 ? `تم إضافة +${deltaDays} يوم للاشتراك بنجاح` : `تم خصم ${Math.abs(deltaDays)} يوم من الاشتراك بنجاح`);
        await fetchCompanyDetails();
      } else {
        setActionError(data?.error || error || 'فشل تعديل مدة الاشتراك');
      }
    } catch (err: any) {
      setActionError(err.message || 'حدث خطأ في الخادم');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleTrial = async (isTrial: boolean) => {
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const { ok, data, error } = await safeFetchJson<any>(`/api/super-admin/companies/${companyId}/subscription`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isTrial }),
      });

      if (ok && data?.success) {
        setActionSuccess(`تم تحويل نوع الحساب بنجاح إلى: ${isTrial ? 'فترة تجريبية' : 'اشتراك رسمي مدفوع'}`);
        await fetchCompanyDetails();
      } else {
        setActionError(data?.error || error || 'فشل تحديث نوع الحساب');
      }
    } catch (err: any) {
      setActionError(err.message || 'حدث خطأ في الخادم');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const { ok, data, error } = await safeFetchJson<any>(`/api/super-admin/companies/${companyId}/subscription`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          daysToAdd: paymentForm.extensionDays,
          planCode: paymentForm.planCode,
          planName: paymentForm.planName,
          isTrial: false,
          payment: {
            amount: paymentForm.amount,
            currency: 'EGP',
            paymentMethod: paymentForm.paymentMethod,
            receiptNumber: paymentForm.receiptNumber,
            notes: paymentForm.notes,
          }
        }),
      });

      if (ok && data?.success) {
        setActionSuccess(`تم تسجيل السداد وتمديد الاشتراك بنجاح (+${paymentForm.extensionDays} يوم - ${paymentForm.amount} ج)`);
        setShowPaymentModal(false);
        await fetchCompanyDetails();
      } else {
        setActionError(data?.error || error || 'فشل تسجيل السداد');
      }
    } catch (err: any) {
      setActionError(err.message || 'حدث خطأ في الخادم');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExtend = (days: number) => handleModifyDays(days);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-20 text-slate-500 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <span className="text-xs font-semibold">جاري تحميل ملف الشركة الكامل...</span>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="text-center p-16 bg-white border border-slate-200 rounded-2xl">
        <Building2 className="w-12 h-12 mx-auto text-slate-600 mb-3" />
        <div className="text-base font-bold text-slate-900">الشركة غير موجودة</div>
        <button
          onClick={() => onNavigate('/super-admin/companies')}
          className="mt-4 px-4 py-2 bg-blue-600 text-slate-900 rounded-xl text-xs font-bold"
        >
          العودة لقائمة الشركات
        </button>
      </div>
    );
  }

  return (
    <div id="super-admin-company-detail-view" className="space-y-6 animate-in fade-in duration-200">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('/super-admin/companies')}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900">{company.name}</h1>
              {company.status === 'active' ? (
                <span className="px-2.5 py-0.5 rounded-xl text-xs font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                  نشطة
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-xl text-xs font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                  {company.status === 'suspended' ? 'موقوفة' : company.status}
                </span>
              )}
              {company.is_online && (
                <span className="px-2.5 py-0.5 rounded-xl text-xs font-bold bg-emerald-950 text-emerald-600 border border-emerald-800 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-xl bg-emerald-400 animate-ping" />
                  متصلة الآن
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 font-mono mt-0.5">معرف الشركة: {company.id}</p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {hasPermission('companies.suspend') && company.status === 'active' && (
            <button
              onClick={() => handleStatusToggle('suspended')}
              disabled={actionLoading}
              className="px-3 py-2 bg-amber-600/20 hover:bg-amber-600 text-amber-600 hover:text-white border border-amber-500/30 rounded-xl text-xs font-bold transition"
            >
              إيقاف الشركة
            </button>
          )}

          {hasPermission('companies.suspend') && company.status === 'suspended' && (
            <button
              onClick={() => handleStatusToggle('active')}
              disabled={actionLoading}
              className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-600 hover:text-white border border-emerald-500/30 rounded-xl text-xs font-bold transition"
            >
              تفعيل الشركة
            </button>
          )}

          {hasPermission('subscriptions.edit') && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => handleExtend(7)}
                disabled={actionLoading}
                className="px-2.5 py-2 bg-blue-600/20 hover:bg-blue-600 text-blue-600 hover:text-slate-900 border border-blue-500/30 rounded-xl text-xs font-bold transition"
              >
                +7 أيام
              </button>
              <button
                onClick={() => handleExtend(30)}
                disabled={actionLoading}
                className="px-2.5 py-2 bg-blue-600 hover:bg-blue-500 text-slate-900 rounded-xl text-xs font-bold shadow-md shadow-blue-600/20 transition"
              >
                +30 يوم
              </button>
            </div>
          )}
        </div>
      </div>

      {actionSuccess && (
        <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-semibold rounded-xl flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        {[
          { id: 'overview', label: 'نظرة عامة والاشتراك', icon: Building2 },
          { id: 'couriers', label: `المناديب (${company.couriers?.length || 0})`, icon: Users },
          { id: 'merchants', label: `المتاجر (${company.merchants?.length || 0})`, icon: Store },
          { id: 'orders', label: `الشحنات (${company.recent_orders?.length || 0})`, icon: Package },
          { id: 'payments', label: `المدفوعات (${company.payments?.length || 0})`, icon: CreditCard },
          { id: 'logs', label: 'سجل العمليات', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                isActive
                  ? 'bg-blue-600 text-slate-900 shadow-md shadow-blue-600/30'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl space-y-4">
            <h2 className="text-sm font-bold text-slate-900">بيانات الشركة</h2>
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-500 block text-[11px]">اسم الشركة</span>
                <span className="font-semibold text-slate-900">{company.name}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">البريد الإلكتروني</span>
                <span className="font-semibold text-slate-700">{company.email || 'غير مسجل'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">رقم الهاتف</span>
                <span className="font-semibold text-slate-700">{company.phone || 'غير مسجل'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">العنوان</span>
                <span className="font-semibold text-slate-700">{company.address || 'غير محدد'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">تاريخ الانضمام</span>
                <span className="font-semibold text-slate-700">{new Date(company.created_at).toLocaleDateString('ar-EG')}</span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" />
                حالة الاشتراك والباقة
              </h2>
              <span className={`px-2.5 py-0.5 rounded-xl text-xs font-bold ${
                company.is_trial ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
              }`}>
                {company.is_trial ? 'فترة تجريبية 30 يوم' : 'اشتراك رسمي مدفوع'}
              </span>
            </div>
            
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-500 block text-[11px]">الباقة المعتمدة</span>
                <span className="font-bold text-blue-600 text-sm">{company.plan_name || 'باقة 6 شهور (6,900 ج)'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">تاريخ انتهاء الصلاحية</span>
                <span className="font-bold text-slate-900 text-sm">
                  {company.subscription_end_date ? new Date(company.subscription_end_date).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }) : 'غير محدد'}
                </span>
              </div>
            </div>

            {hasPermission('subscriptions.edit') && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="text-[11px] font-bold text-slate-500">إجراءات تعديل المدة السريعة:</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => handleModifyDays(7)}
                    disabled={actionLoading}
                    className="px-2.5 py-1.5 bg-blue-950 hover:bg-blue-900 text-blue-300 border border-blue-800/60 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> 7 أيام
                  </button>
                  <button
                    onClick={() => handleModifyDays(30)}
                    disabled={actionLoading}
                    className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-slate-900 rounded-xl text-xs font-bold shadow-sm transition flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> 30 يوم
                  </button>
                  <button
                    onClick={() => handleModifyDays(180)}
                    disabled={actionLoading}
                    className="px-2.5 py-1.5 bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-800/60 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> 6 شهور
                  </button>
                  <button
                    onClick={() => handleModifyDays(365)}
                    disabled={actionLoading}
                    className="px-2.5 py-1.5 bg-purple-950 hover:bg-purple-900 text-purple-300 border border-purple-800/60 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> 1 سنة
                  </button>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => handleModifyDays(-7)}
                    disabled={actionLoading}
                    className="flex-1 px-2 py-1.5 bg-slate-100 hover:bg-rose-950 text-slate-700 hover:text-rose-300 border border-slate-200 hover:border-rose-800 rounded-xl text-[11px] font-bold transition"
                  >
                    -7 أيام (خصم)
                  </button>
                  <button
                    onClick={() => handleToggleTrial(!company.is_trial)}
                    disabled={actionLoading}
                    className="flex-1 px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-[11px] font-bold transition"
                  >
                    {company.is_trial ? 'تحويل لمدفوع' : 'تحويل لتجريبي'}
                  </button>
                </div>

                <button
                  onClick={() => setShowPaymentModal(true)}
                  disabled={actionLoading}
                  className="w-full mt-2 py-2 px-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-900 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-900/30 transition"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  تسجيل سداد يدوي وتجديد الاشتراك
                </button>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl space-y-4">
            <h2 className="text-sm font-bold text-slate-900">إحصائيات التشغيل</h2>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">إجمالي المناديب:</span>
                <span className="font-bold text-slate-900">{company.couriers?.length || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">إجمالي المتاجر:</span>
                <span className="font-bold text-slate-900">{company.merchants?.length || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">إجمالي الشحنات:</span>
                <span className="font-bold text-slate-900">{company.recent_orders?.length || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">المستخدمون المتصلون الآن:</span>
                <span className="font-bold text-emerald-600">{company.active_users_online_count || 0}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Couriers */}
      {activeTab === 'couriers' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl">
          <h2 className="text-sm font-bold text-slate-900 mb-4">قائمة مناديب الشركة</h2>
          {company.couriers?.length === 0 ? (
            <div className="text-center p-8 text-slate-500 font-medium text-xs">لا يوجد مناديب مسجلين في هذه الشركة</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">اسم المندوب</th>
                    <th className="py-2.5 px-4">كود الموظف</th>
                    <th className="py-2.5 px-4">رقم الهاتف</th>
                    <th className="py-2.5 px-4">المنطقة</th>
                    <th className="py-2.5 px-4">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {company.couriers.map((c: any) => (
                    <tr key={c.id} className="hover:bg-slate-100/40">
                      <td className="py-3 px-4 font-bold text-slate-900">{c.full_name}</td>
                      <td className="py-3 px-4 font-mono text-slate-700">{c.employee_id}</td>
                      <td className="py-3 px-4 text-slate-700">{c.phone}</td>
                      <td className="py-3 px-4 text-slate-500">{c.area || 'غير محدد'}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${c.status === 'active' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                          {c.status === 'active' ? 'نشط' : c.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Merchants */}
      {activeTab === 'merchants' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl">
          <h2 className="text-sm font-bold text-slate-900 mb-4">قائمة المتاجر والتجار</h2>
          {company.merchants?.length === 0 ? (
            <div className="text-center p-8 text-slate-500 font-medium text-xs">لا يوجد متاجر مسجلة في هذه الشركة</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">اسم المتجر</th>
                    <th className="py-2.5 px-4">المالك</th>
                    <th className="py-2.5 px-4">الهاتف</th>
                    <th className="py-2.5 px-4">العنوان</th>
                    <th className="py-2.5 px-4">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {company.merchants.map((m: any) => (
                    <tr key={m.id} className="hover:bg-slate-100/40">
                      <td className="py-3 px-4 font-bold text-slate-900">{m.store_name}</td>
                      <td className="py-3 px-4 text-slate-700">{m.owner_name}</td>
                      <td className="py-3 px-4 text-slate-700">{m.phone}</td>
                      <td className="py-3 px-4 text-slate-500">{m.address}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${m.status === 'active' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                          {m.status === 'active' ? 'نشط' : m.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Orders */}
      {activeTab === 'orders' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl">
          <h2 className="text-sm font-bold text-slate-900 mb-4">أحدث الشحنات المسجلة</h2>
          {company.recent_orders?.length === 0 ? (
            <div className="text-center p-8 text-slate-500 font-medium text-xs">لا توجد شحنات مسجلة</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">رقم الشحنة</th>
                    <th className="py-2.5 px-4">العميل</th>
                    <th className="py-2.5 px-4">المبلغ</th>
                    <th className="py-2.5 px-4">الحالة</th>
                    <th className="py-2.5 px-4">التاريخ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {company.recent_orders.map((o: any) => (
                    <tr key={o.id} className="hover:bg-slate-100/40">
                      <td className="py-3 px-4 font-bold text-slate-900 font-mono">#{o.order_number}</td>
                      <td className="py-3 px-4 text-slate-700">{o.customer_name} ({o.customer_phone})</td>
                      <td className="py-3 px-4 font-bold text-emerald-600">{o.cod_amount} ج.م</td>
                      <td className="py-3 px-4 text-slate-700">{o.status}</td>
                      <td className="py-3 px-4 text-slate-500 font-medium">{new Date(o.created_at).toLocaleDateString('ar-EG')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Payments */}
      {activeTab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl">
          <h2 className="text-sm font-bold text-slate-900 mb-4">سجل مدفوعات الشركة</h2>
          {company.payments?.length === 0 ? (
            <div className="text-center p-8 text-slate-500 font-medium text-xs">لا توجد مدفوعات مسجلة لهذه الشركة</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">رقم الدفعة</th>
                    <th className="py-2.5 px-4">المبلغ</th>
                    <th className="py-2.5 px-4">طريقة الدفع</th>
                    <th className="py-2.5 px-4">الحالة</th>
                    <th className="py-2.5 px-4">التاريخ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {company.payments.map((p: any) => (
                    <tr key={p.id} className="hover:bg-slate-100/40">
                      <td className="py-3 px-4 font-bold text-slate-900 font-mono">{p.payment_number}</td>
                      <td className="py-3 px-4 font-bold text-emerald-600">{p.amount} {p.currency || 'EGP'}</td>
                      <td className="py-3 px-4 text-slate-700">{p.payment_method}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${p.status === 'paid' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>
                          {p.status === 'paid' ? 'مدفوعة' : p.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-medium">{new Date(p.payment_date).toLocaleDateString('ar-EG')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 6: Activity Logs */}
      {activeTab === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl space-y-3">
          <h2 className="text-sm font-bold text-slate-900 mb-2">سجل العمليات المتعلقة بالشركة</h2>
          {company.activity_logs?.length === 0 ? (
            <div className="text-center p-8 text-slate-500 font-medium text-xs">لا توجد عمليات مسجلة</div>
          ) : (
            company.activity_logs.map((log: any) => (
              <div key={log.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex items-start justify-between">
                <div>
                  <div className="font-semibold text-slate-900">{log.details}</div>
                  <div className="text-[11px] text-slate-500 mt-1">بواسطة: {log.actor}</div>
                </div>
                <span className="text-[10px] text-slate-500">{new Date(log.created_at).toLocaleDateString('ar-EG')}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Manual Payment & Plan Extension Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-50/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">تسجيل سداد يدوي وتجديد الاشتراك</h3>
                  <p className="text-xs text-slate-500">شركة: {company.name}</p>
                </div>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                className="text-slate-500 hover:text-slate-900 p-1 rounded-lg hover:bg-slate-100 transition"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitManualPayment} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1.5">اختر الباقة الرسمية</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentForm({
                      ...paymentForm,
                      planCode: 'semi_annual',
                      planName: 'باقة 6 شهور',
                      amount: 6900,
                      extensionDays: 180,
                    })}
                    className={`p-3 rounded-xl border text-right transition ${
                      paymentForm.planCode === 'semi_annual'
                        ? 'border-blue-500 bg-blue-500/10 text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-200'
                    }`}
                  >
                    <div className="font-bold text-slate-900 text-xs">باقة 6 شهور</div>
                    <div className="text-emerald-600 font-extrabold mt-1">6,900 ج.م</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">+180 يوم</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentForm({
                      ...paymentForm,
                      planCode: 'annual',
                      planName: 'باقة سنة كاملة (12 شهر)',
                      amount: 12900,
                      extensionDays: 365,
                    })}
                    className={`p-3 rounded-xl border text-right transition ${
                      paymentForm.planCode === 'annual'
                        ? 'border-blue-500 bg-blue-500/10 text-slate-900'
                        : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-200'
                    }`}
                  >
                    <div className="font-bold text-slate-900 text-xs flex items-center justify-between">
                      <span>باقة سنة كاملة</span>
                      <span className="text-[9px] bg-blue-500/20 text-blue-600 px-1 py-0.5 rounded">الأفضل</span>
                    </div>
                    <div className="text-emerald-600 font-extrabold mt-1">12,900 ج.م</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">+365 يوم</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">المبلغ المحصل (ج.م)</label>
                  <input
                    type="number"
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">أيام التمديد (+يوم)</label>
                  <input
                    type="number"
                    value={paymentForm.extensionDays}
                    onChange={(e) => setPaymentForm({ ...paymentForm, extensionDays: Number(e.target.value) })}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">طريقة الدفع</label>
                  <select
                    value={paymentForm.paymentMethod}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none focus:border-blue-500"
                  >
                    <option value="instapay">إنستاباي (InstaPay)</option>
                    <option value="bank_transfer">تحويل بنكي رسمي</option>
                    <option value="vodafone_cash">فودافون كاش / محفظة إلكترونية</option>
                    <option value="cash">سداد نقدي / كاش</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">رقم الإيصال / المرجع</label>
                  <input
                    type="text"
                    value={paymentForm.receiptNumber}
                    onChange={(e) => setPaymentForm({ ...paymentForm, receiptNumber: e.target.value })}
                    placeholder="مثال: REF-983742"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">ملاحظات إضافية (اختياري)</label>
                <textarea
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  rows={2}
                  placeholder="أي ملاحظات حول العملية..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-900 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-900 rounded-xl font-bold shadow-lg shadow-emerald-900/30 flex items-center gap-1.5 transition"
                >
                  {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>تأكيد السداد وتمديد الاشتراك</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
