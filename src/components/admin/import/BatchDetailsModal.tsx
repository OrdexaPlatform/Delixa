import React, { useState, useEffect } from 'react';
import { 
  FileSpreadsheet, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Download, 
  UserCheck, 
  Trash2, 
  Edit3, 
  Save, 
  RefreshCw, 
  Truck, 
  Calendar,
  Store,
  FileText,
  Ban,
  Clock,
  ArrowRight
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useLanguage } from '../../../contexts/LanguageContext';
import { db } from '../../../lib/db';
import { ShipmentImportBatch, ShipmentImportRow, Courier } from '../../../types';
import { exportErrorsToExcel, downloadExcelFile } from '../../../lib/excelEngine';
import { governorateLabelAr } from '../../../lib/labels.mjs';

interface BatchDetailsModalProps {
  isOpen: boolean;
  batchId: string;
  onClose: () => void;
  onRefresh: () => void;
}

export const BatchDetailsModal: React.FC<BatchDetailsModalProps> = ({
  isOpen,
  batchId,
  onClose,
  onRefresh,
}) => {
  const { session } = useAuth();
  const currentCompany = session?.company;
  const currentProfile = session?.profile;
  const { t, language } = useLanguage();
  const isRtl = language === 'ar';

  const [batch, setBatch] = useState<ShipmentImportBatch | null>(null);
  const [rows, setRows] = useState<ShipmentImportRow[]>([]);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'valid' | 'warning' | 'error' | 'imported'>('all');
  
  // Rejection modal state
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Auto assign options
  const [autoAssignOnApprove, setAutoAssignOnApprove] = useState(true);
  const [ignoreDuplicates, setIgnoreDuplicates] = useState(true);

  // Row inline edit
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editingData, setEditingData] = useState<any>(null);

  const loadBatchDetails = async () => {
    if (!currentCompany?.id || !batchId) return;
    try {
      setLoading(true);
      const data = await db.getImportBatchById(currentCompany.id, batchId);
      if (data) {
        setBatch(data);
        setRows(data.rows || []);
      }
      const cList = await db.getCouriers(currentCompany.id);
      setCouriers(cList || []);
    } catch (err: any) {
      console.error('Error loading batch:', err);
      setErrorMessage('فشل تحميل تفاصيل الدفعة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && batchId) {
      loadBatchDetails();
    }
  }, [isOpen, batchId]);

  if (!isOpen) return null;

  // Approve batch
  const handleApproveBatch = async () => {
    if (!currentCompany?.id || !batchId) return;
    try {
      setActionLoading(true);
      setErrorMessage(null);
      await db.approveAndImportBatch(currentCompany.id, batchId, {
        reviewerName: currentProfile?.full_name || 'مدير النظام',
        autoAssign: autoAssignOnApprove,
        ignoreDuplicates,
      });
      setSuccessMessage('تم اعتماد الدفعة واستيراد الشحنات بنجاح.');
      await loadBatchDetails();
      onRefresh();
    } catch (err: any) {
      console.error('Error approving batch:', err);
      setErrorMessage(err.message || 'فشل اعتماد الدفعة.');
    } finally {
      setActionLoading(false);
    }
  };

  // Reject batch
  const handleRejectBatch = async () => {
    if (!currentCompany?.id || !batchId) return;
    try {
      setActionLoading(true);
      await db.rejectImportBatch(currentCompany.id, batchId, rejectReason || 'تم رفض الدفعة');
      setShowRejectModal(false);
      setSuccessMessage('تم رفض الدفعة.');
      await loadBatchDetails();
      onRefresh();
    } catch (err: any) {
      console.error('Error rejecting batch:', err);
      setErrorMessage('فشل رفض الدفعة.');
    } finally {
      setActionLoading(false);
    }
  };

  // Auto-assign couriers
  const handleAutoAssign = async () => {
    if (!currentCompany?.id || !batchId) return;
    try {
      setActionLoading(true);
      const res = await db.autoAssignBatchOrders(currentCompany.id, batchId);
      setSuccessMessage(`تم تعيين ${res} شحنة للمناديب تلقائياً.`);
      await loadBatchDetails();
      onRefresh();
    } catch (err: any) {
      console.error('Error auto assigning:', err);
      setErrorMessage(err.message || 'فشل التعيين التلقائي.');
    } finally {
      setActionLoading(false);
    }
  };

  // Save edited row
  const handleSaveRow = async () => {
    if (!currentCompany?.id || !editingRowId || !editingData) return;
    try {
      await db.updateImportRow(currentCompany.id, editingRowId, editingData);
      setEditingRowId(null);
      setEditingData(null);
      await loadBatchDetails();
    } catch (err: any) {
      console.error('Error updating row:', err);
      setErrorMessage('فشل تعديل السطر.');
    }
  };

  // Delete row
  const handleDeleteRow = async (rowId: string) => {
    if (!currentCompany?.id) return;
    try {
      await db.deleteImportRow(currentCompany.id, rowId);
      await loadBatchDetails();
    } catch (err: any) {
      console.error('Error deleting row:', err);
    }
  };

  const filteredRows = rows.filter(r => {
    if (filterStatus === 'valid') return r.status === 'valid';
    if (filterStatus === 'warning') return r.status === 'warning' || r.is_duplicate;
    if (filterStatus === 'error') return r.status === 'error';
    if (filterStatus === 'imported') return r.status === 'imported';
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl my-6 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/30 border border-indigo-400/40 flex items-center justify-center text-indigo-300">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">مراجعة وتدقيق دفعة الشحنات</h2>
                <span className="font-mono text-xs px-2 py-0.5 bg-slate-800 text-indigo-300 rounded border border-slate-700">
                  {batch?.batch_number}
                </span>
              </div>
              <p className="text-xs text-slate-400">ملف: {batch?.filename} • تاجر: {batch?.merchant?.store_name || 'التاجر'}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {batch?.status === 'under_review' && (
              <span className="px-3 py-1 bg-amber-500/20 border border-amber-500/40 text-amber-300 rounded-full text-xs font-bold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> بانتظار الاعتماد
              </span>
            )}
            {batch?.status === 'imported' && (
              <span className="px-3 py-1 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-full text-xs font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> تم الاستيراد بنجاح
              </span>
            )}
            {batch?.status === 'rejected' && (
              <span className="px-3 py-1 bg-rose-500/20 border border-rose-500/40 text-rose-300 rounded-full text-xs font-bold flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5" /> دفعة مرفوضة
              </span>
            )}
            <button 
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors ml-2"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Alerts */}
        {errorMessage && (
          <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          
          {/* Metadata Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="text-[11px] text-slate-500 font-medium block">إجمالي الشحنات</span>
              <span className="text-lg font-bold text-slate-900">{batch?.total_rows || 0}</span>
            </div>
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3">
              <span className="text-[11px] text-emerald-700 font-medium block">السليمة</span>
              <span className="text-lg font-bold text-emerald-700">{batch?.valid_rows || 0}</span>
            </div>
            <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3">
              <span className="text-[11px] text-amber-700 font-medium block">تحذيرات / تكرار</span>
              <span className="text-lg font-bold text-amber-700">{batch?.warning_rows || 0}</span>
            </div>
            <div className="bg-rose-50/50 border border-rose-200 rounded-xl p-3">
              <span className="text-[11px] text-rose-700 font-medium block">صفوف بها أخطاء</span>
              <span className="text-lg font-bold text-rose-700">{batch?.error_rows || 0}</span>
            </div>
            <div className="bg-indigo-50/50 border border-indigo-200 rounded-xl p-3">
              <span className="text-[11px] text-indigo-700 font-medium block">تم استيرادها</span>
              <span className="text-lg font-bold text-indigo-700">{batch?.imported_rows || 0}</span>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="text-[11px] text-slate-500 font-medium block">المندوبين الموزعين</span>
              <span className="text-lg font-bold text-slate-900">{batch?.auto_assigned ? 'تم التوزيع' : 'معلق'}</span>
            </div>
          </div>

          {/* Action Bar & Controls for Admin */}
          {batch?.status === 'under_review' && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={autoAssignOnApprove} 
                    onChange={e => setAutoAssignOnApprove(e.target.checked)} 
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500" 
                  />
                  <span className="text-xs font-bold text-slate-800">
                    توزيع تلقائي على المناديب حسب المنطقة فور الاعتماد
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={ignoreDuplicates} 
                    onChange={e => setIgnoreDuplicates(e.target.checked)} 
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500" 
                  />
                  <span className="text-xs font-bold text-slate-800">
                    تجاوز واستيراد الشحنات المشتبه في تكرارها
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRejectModal(true)}
                  disabled={actionLoading}
                  className="px-4 py-2 bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>رفض الدفعة</span>
                </button>

                <button
                  type="button"
                  onClick={handleApproveBatch}
                  disabled={actionLoading || (batch.valid_rows === 0)}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
                >
                  {actionLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>اعتماد الدفعة وتحويلها لشحنات</span>
                </button>
              </div>
            </div>
          )}

          {/* If already imported but not auto-assigned */}
          {batch?.status === 'imported' && !batch?.auto_assigned && (
            <div className="p-3.5 bg-indigo-50 border border-indigo-100 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Truck className="w-5 h-5 text-indigo-600" />
                <span className="text-xs font-bold text-indigo-950">
                  تم استيراد الشحنات، ولكن لم يتم تعيين المناديب بعد. هل ترغب في التعيين التلقائي؟
                </span>
              </div>
              <button
                type="button"
                onClick={handleAutoAssign}
                disabled={actionLoading}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>تعيين المناديب تلقائياً</span>
              </button>
            </div>
          )}

          {/* Grid Filters & Export */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setFilterStatus('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                جميع الصفوف ({rows.length})
              </button>
              <button
                onClick={() => setFilterStatus('valid')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'valid' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                السليمة
              </button>
              <button
                onClick={() => setFilterStatus('warning')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'warning' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                التحذيرات / التكرار
              </button>
              <button
                onClick={() => setFilterStatus('error')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'error' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                }`}
              >
                الأخطاء
              </button>
              <button
                onClick={() => setFilterStatus('imported')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  filterStatus === 'imported' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                }`}
              >
                المستوردة فعلياً
              </button>
            </div>

            {batch && (
              <button
                type="button"
                onClick={() => {
                  const buffer = exportErrorsToExcel(rows as any, batch.filename);
                  downloadExcelFile(buffer, `Export_${batch.filename}.xlsx`);
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير إلى Excel</span>
              </button>
            )}
          </div>

          {/* Rows Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-right text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 z-10">
                  <tr>
                    <th className="p-2.5 border-b border-slate-200 w-10">#</th>
                    <th className="p-2.5 border-b border-slate-200">الحالة</th>
                    <th className="p-2.5 border-b border-slate-200">رقم الشحنة المنشأة</th>
                    <th className="p-2.5 border-b border-slate-200">العميل</th>
                    <th className="p-2.5 border-b border-slate-200">الهاتف</th>
                    <th className="p-2.5 border-b border-slate-200">المحافظة والمنطقة</th>
                    <th className="p-2.5 border-b border-slate-200">العنوان</th>
                    <th className="p-2.5 border-b border-slate-200">المبلغ</th>
                    <th className="p-2.5 border-b border-slate-200">المندوب المعين</th>
                    <th className="p-2.5 border-b border-slate-200">ملاحظات / أخطاء</th>
                    {batch?.status === 'under_review' && (
                      <th className="p-2.5 border-b border-slate-200 text-center w-20">تحكم</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-slate-400 font-medium">
                        لا توجد صفوف تطابق الفلتر الحالي.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const isEditing = editingRowId === row.id;
                      const assignedCourier = couriers.find(c => c.id === row.assigned_courier_id);

                      return (
                        <tr 
                          key={row.id} 
                          className={`hover:bg-slate-50/80 transition-colors ${
                            row.status === 'error' ? 'bg-rose-50/20' : row.status === 'warning' ? 'bg-amber-50/15' : ''
                          }`}
                        >
                          <td className="p-2.5 font-bold text-slate-500">{row.row_index}</td>

                          <td className="p-2.5 whitespace-nowrap">
                            {row.status === 'imported' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                                <CheckCircle2 className="w-3 h-3" /> تم الاستيراد
                              </span>
                            )}
                            {row.status === 'valid' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" /> سليم
                              </span>
                            )}
                            {row.status === 'warning' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                                <AlertTriangle className="w-3 h-3" /> {row.is_duplicate ? 'مكرر' : 'تحذير'}
                              </span>
                            )}
                            {row.status === 'error' && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                                <XCircle className="w-3 h-3" /> خطأ
                              </span>
                            )}
                          </td>

                          {/* Created Order Number */}
                          <td className="p-2.5 font-mono text-slate-800 font-bold">
                            {row.created_order_number ? (
                              <span className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                                {row.created_order_number}
                              </span>
                            ) : (
                              row.external_order_id || '-'
                            )}
                          </td>

                          {/* Customer */}
                          <td className="p-2.5 font-bold text-slate-900">
                            {isEditing ? (
                              <input 
                                type="text" 
                                value={editingData.customer_name} 
                                onChange={e => setEditingData({ ...editingData, customer_name: e.target.value })} 
                                className="p-1 border rounded w-28 text-xs font-bold" 
                              />
                            ) : (
                              row.customer_name
                            )}
                          </td>

                          {/* Phone */}
                          <td className="p-2.5 font-mono text-slate-700" dir="ltr">
                            {isEditing ? (
                              <input 
                                type="text" 
                                value={editingData.customer_phone} 
                                onChange={e => setEditingData({ ...editingData, customer_phone: e.target.value })} 
                                className="p-1 border rounded w-28 text-xs font-mono" 
                              />
                            ) : (
                              row.customer_phone
                            )}
                          </td>

                          {/* Governorate & Area */}
                          <td className="p-2.5 text-slate-700">
                            {isEditing ? (
                              <div className="space-y-1">
                                <input 
                                  type="text" 
                                  value={editingData.governorate} 
                                  onChange={e => setEditingData({ ...editingData, governorate: e.target.value })} 
                                  className="p-1 border rounded w-28 text-xs" 
                                />
                                <input 
                                  type="text" 
                                  value={editingData.city_area} 
                                  onChange={e => setEditingData({ ...editingData, city_area: e.target.value })} 
                                  className="p-1 border rounded w-28 text-xs" 
                                />
                              </div>
                            ) : (
                              <span>{governorateLabelAr(row.governorate)} - {row.city_area}</span>
                            )}
                          </td>

                          {/* Address */}
                          <td className="p-2.5 text-slate-600 max-w-xs truncate" title={row.customer_address}>
                            {isEditing ? (
                              <input 
                                type="text" 
                                value={editingData.customer_address} 
                                onChange={e => setEditingData({ ...editingData, customer_address: e.target.value })} 
                                className="p-1 border rounded w-44 text-xs" 
                              />
                            ) : (
                              row.customer_address
                            )}
                          </td>

                          {/* COD Amount */}
                          <td className="p-2.5 font-bold text-indigo-700 whitespace-nowrap">
                            {isEditing ? (
                              <input 
                                type="number" 
                                value={editingData.cod_amount} 
                                onChange={e => setEditingData({ ...editingData, cod_amount: e.target.value })} 
                                className="p-1 border rounded w-20 text-xs font-bold" 
                              />
                            ) : (
                              `${row.cod_amount} ج.م`
                            )}
                          </td>

                          {/* Assigned Courier */}
                          <td className="p-2.5">
                            {assignedCourier ? (
                              <span className="text-slate-800 font-bold flex items-center gap-1">
                                <Truck className="w-3.5 h-3.5 text-indigo-600" />
                                {assignedCourier.full_name} ({assignedCourier.employee_id})
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          {/* Notes / Errors */}
                          <td className="p-2.5">
                            {row.validation_errors && row.validation_errors.length > 0 && (
                              <div className="text-[11px] text-rose-600 font-medium">
                                {row.validation_errors.join(' • ')}
                              </div>
                            )}
                            {row.validation_warnings && row.validation_warnings.length > 0 && (
                              <div className="text-[11px] text-amber-600 font-medium">
                                {row.validation_warnings.join(' • ')}
                              </div>
                            )}
                            {row.is_duplicate && (
                              <div className="text-[11px] text-amber-700 font-semibold">
                                {row.duplicate_reason || 'احتمال تكرار'}
                              </div>
                            )}
                            {(!row.validation_errors || row.validation_errors.length === 0) && (!row.validation_warnings || row.validation_warnings.length === 0) && !row.is_duplicate && (
                              <span className="text-[11px] text-slate-400">لا توجد ملاحظات</span>
                            )}
                          </td>

                          {/* Actions */}
                          {batch?.status === 'under_review' && (
                            <td className="p-2.5 text-center whitespace-nowrap">
                              {isEditing ? (
                                <div className="flex items-center justify-center gap-1">
                                  <button 
                                    onClick={handleSaveRow} 
                                    className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-700"
                                    title="حفظ"
                                  >
                                    <Save className="w-3.5 h-3.5" />
                                  </button>
                                  <button 
                                    onClick={() => { setEditingRowId(null); setEditingData(null); }} 
                                    className="p-1 bg-slate-200 text-slate-700 rounded hover:bg-slate-300"
                                    title="إلغاء"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-center gap-1">
                                  <button 
                                    onClick={() => { setEditingRowId(row.id); setEditingData({ ...row }); }} 
                                    className="p-1 text-slate-500 hover:text-indigo-600 rounded hover:bg-indigo-50"
                                    title="تعديل السطر"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button 
                                    onClick={() => handleDeleteRow(row.id)} 
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                                    title="حذف السطر"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-colors"
          >
            إغلاق
          </button>
        </div>

      </div>

      {/* Reject Reason Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900 mb-2">تأكيد رفض الدفعة</h3>
            <p className="text-xs text-slate-500 mb-4">يرجى كتابة سبب رفض الدفعة ليظهر للتاجر أو المسؤول:</p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="مثال: أسعار الشحن غير متفق عليها أو العناوين غير واضحة..."
              className="w-full p-2.5 text-xs border rounded-xl bg-slate-50 mb-4"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleRejectBatch}
                disabled={actionLoading}
                className="px-4 py-2 bg-rose-600 text-white rounded-lg text-xs font-bold hover:bg-rose-700"
              >
                تأكيد الرفض
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
