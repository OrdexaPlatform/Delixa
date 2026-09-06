import React, { useState, useEffect } from 'react';
import { 
  FileSpreadsheet, 
  UploadCloud, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Ban, 
  Search, 
  Filter, 
  RefreshCw, 
  Eye, 
  UserCheck,
  Building2,
  Calendar,
  Layers,
  ArrowUpDown,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { db } from '../../lib/db';
import { ShipmentImportBatch, Merchant } from '../../types';
import { ExcelImportWizard } from '../../components/admin/import/ExcelImportWizard';
import { BatchDetailsModal } from '../../components/admin/import/BatchDetailsModal';
import { generateExcelTemplate, downloadExcelFile } from '../../lib/excelEngine';

export const ShipmentImportsPage: React.FC = () => {
  const { session } = useAuth();
  const currentCompany = session?.company;
  const currentProfile = session?.profile;
  const { t, language } = useLanguage();
  const isRtl = language === 'ar';

  const [batches, setBatches] = useState<ShipmentImportBatch[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMerchant, setFilterMerchant] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Modals
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);

  const loadData = async () => {
    if (!currentCompany?.id) return;
    try {
      setLoading(true);
      const [batchesList, merchantsList] = await Promise.all([
        db.getImportBatches(currentCompany.id),
        db.getMerchants(currentCompany.id),
      ]);
      setBatches(batchesList || []);
      setMerchants(merchantsList || []);
    } catch (err: any) {
      console.error('Error loading import batches:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentCompany?.id]);

  // Metrics
  const totalBatches = batches.length;
  const underReviewCount = batches.filter(b => b.status === 'under_review').length;
  const totalImportedRows = batches.reduce((acc, b) => acc + (b.imported_rows || 0), 0);
  const totalRowsUploaded = batches.reduce((acc, b) => acc + (b.total_rows || 0), 0);

  // Filtered List
  const filteredBatches = batches.filter((b) => {
    const matchesSearch = 
      b.batch_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.filename.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.merchant?.store_name && b.merchant.store_name.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesMerchant = filterMerchant === 'all' || b.merchant_id === filterMerchant;
    const matchesStatus = filterStatus === 'all' || b.status === filterStatus;

    return matchesSearch && matchesMerchant && matchesStatus;
  });

  return (
    <div className="space-y-6 pb-12">
      
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-l from-indigo-900 via-slate-900 to-slate-950 p-6 md:p-8 rounded-3xl text-white shadow-xl">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <span className="px-3 py-1 bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold rounded-full">
              نظام الاستيراد الذكي (Excel & Bulk)
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            استيراد وإدارة شحنات Excel المجمعة
          </h1>
          <p className="text-slate-300 text-xs md:text-sm max-w-2xl leading-relaxed">
            رفع ملفات الشحنات بضغطة زر، مطابقة تلقائية للأعمدة، تدقيق فوري لصحة البيانات والهواتف، واكتشاف التكرارات مع التعيين التلقائي للمناديب.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const buffer = generateExcelTemplate('DELIXA_Standard');
              downloadExcelFile(buffer, 'DELIXA_Smart_Bulk_Import_Template.xlsx');
            }}
            className="px-4 py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-2xl text-xs font-bold transition-all flex items-center gap-2 backdrop-blur-md"
          >
            <Download className="w-4 h-4" />
            <span>تحميل نموذج Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setIsWizardOpen(true)}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-indigo-600/30 hover:scale-[1.02] active:scale-98"
          >
            <UploadCloud className="w-4 h-4" />
            <span>رفع ملف إكسيل جديد</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500">إجمالي الدفعات</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">{totalBatches}</div>
          <span className="text-[11px] text-slate-400 font-medium mt-1 block">
            {totalRowsUploaded} شحنة تم رفعها
          </span>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-amber-700">بانتظار المراجعة والاعتماد</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-700">{underReviewCount}</div>
          <span className="text-[11px] text-amber-600 font-medium mt-1 block">
            دفعات تحتاج قرار الإدارة
          </span>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-emerald-700">الشحنات المستوردة بنجاح</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-700">{totalImportedRows}</div>
          <span className="text-[11px] text-emerald-600 font-medium mt-1 block">
            تم تحويلها لطلبات فعلية في النظام
          </span>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500">نسبة نجاح البيانات</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {totalRowsUploaded > 0 ? Math.round((totalImportedRows / totalRowsUploaded) * 100) : 100}%
          </div>
          <span className="text-[11px] text-slate-400 font-medium mt-1 block">
            معدل الاعتماد والاستيراد
          </span>
        </div>

      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="البحث برقم الدفعة أو اسم الملف أو التاجر..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-4 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={filterMerchant}
              onChange={(e) => setFilterMerchant(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none"
            >
              <option value="all">جميع المتاجر ({merchants.length})</option>
              {merchants.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.store_name}
                </option>
              ))}
            </select>
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none"
          >
            <option value="all">جميع الحالات</option>
            <option value="under_review">بانتظار المراجعة والاعتماد</option>
            <option value="imported">تم الاستيراد بنجاح</option>
            <option value="rejected">مرفوضة</option>
          </select>

          <button
            type="button"
            onClick={loadData}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

      </div>

      {/* Batches Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
              <tr>
                <th className="p-4">رقم الدفعة</th>
                <th className="p-4">التاجر / المتجر</th>
                <th className="p-4">اسم الملف والتاريخ</th>
                <th className="p-4">بواسطة</th>
                <th className="p-4">إجمالي الشحنات</th>
                <th className="p-4">حالة الصفوف</th>
                <th className="p-4">حالة الدفعة</th>
                <th className="p-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span>جاري تحميل سجلات الاستيراد...</span>
                  </td>
                </tr>
              ) : filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-400">
                    <FileSpreadsheet className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                    <p className="text-sm font-bold text-slate-700 mb-1">لا توجد دفعات استيراد مسجلة</p>
                    <p className="text-xs text-slate-400 mb-4">ابدأ برفع أول ملف إكسيل لشحنات المتاجر التابعة لشركتك</p>
                    <button
                      type="button"
                      onClick={() => setIsWizardOpen(true)}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2"
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>رفع ملف جديد الآن</span>
                    </button>
                  </td>
                </tr>
              ) : (
                filteredBatches.map((batch) => {
                  return (
                    <tr key={batch.id} className="hover:bg-slate-50/80 transition-colors">
                      
                      {/* Batch Number */}
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-indigo-950 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-lg">
                            {batch.batch_number}
                          </span>
                        </div>
                      </td>

                      {/* Merchant */}
                      <td className="p-4 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-slate-400" />
                          <span>{batch.merchant?.store_name || 'متجر غير معروف'}</span>
                        </div>
                      </td>

                      {/* File & Date */}
                      <td className="p-4">
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="truncate max-w-[160px]" title={batch.filename}>{batch.filename}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span>{new Date(batch.created_at).toLocaleDateString('ar-EG', { dateStyle: 'medium' })}</span>
                          </div>
                        </div>
                      </td>

                      {/* Uploader */}
                      <td className="p-4 text-slate-600">
                        <div className="font-medium text-slate-800">{batch.uploaded_by_name}</div>
                        <div className="text-[10px] text-slate-400">
                          {batch.uploaded_by_role === 'admin' ? 'مدير الشركة' : 'التاجر'}
                        </div>
                      </td>

                      {/* Total */}
                      <td className="p-4">
                        <div className="font-bold text-slate-900 text-sm">{batch.total_rows}</div>
                        <div className="text-[10px] text-slate-400">شحنة</div>
                      </td>

                      {/* Rows breakdown */}
                      <td className="p-4">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded text-[10px]" title="شحنات سليمة">
                            {batch.valid_rows} سليم
                          </span>
                          {batch.warning_rows > 0 && (
                            <span className="px-2 py-0.5 bg-amber-50 text-amber-700 font-bold rounded text-[10px]" title="تحذيرات / تكرار">
                              {batch.warning_rows} تحذير
                            </span>
                          )}
                          {batch.error_rows > 0 && (
                            <span className="px-2 py-0.5 bg-rose-50 text-rose-700 font-bold rounded text-[10px]" title="أخطاء">
                              {batch.error_rows} خطأ
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="p-4">
                        {batch.status === 'under_review' && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-800 rounded-full font-bold text-[11px]">
                            <Clock className="w-3 h-3" /> بانتظار الاعتماد
                          </span>
                        )}
                        {batch.status === 'imported' && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-full font-bold text-[11px]">
                            <CheckCircle2 className="w-3 h-3" /> تم الاستيراد ({batch.imported_rows})
                          </span>
                        )}
                        {batch.status === 'rejected' && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 border border-rose-200 text-rose-800 rounded-full font-bold text-[11px]">
                            <Ban className="w-3 h-3" /> مرفوضة
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-4 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedBatchId(batch.id)}
                          className="px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl font-bold text-xs transition-colors inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{batch.status === 'under_review' ? 'تدقيق واعتماد' : 'عرض التفاصيل'}</span>
                        </button>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Excel Import Wizard Modal */}
      <ExcelImportWizard
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        onSuccess={(batch) => {
          loadData();
          if (batch?.id) setSelectedBatchId(batch.id);
        }}
      />

      {/* Batch Details Modal */}
      {selectedBatchId && (
        <BatchDetailsModal
          isOpen={Boolean(selectedBatchId)}
          batchId={selectedBatchId}
          onClose={() => setSelectedBatchId(null)}
          onRefresh={loadData}
        />
      )}

    </div>
  );
};
