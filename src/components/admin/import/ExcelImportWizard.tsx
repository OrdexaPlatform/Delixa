import React, { useState, useRef, useEffect } from 'react';
import { 
  UploadCloud, 
  FileSpreadsheet, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Download, 
  ArrowRight, 
  ArrowLeft, 
  Trash2, 
  Edit3, 
  Save, 
  Check, 
  HelpCircle,
  RefreshCw,
  Sparkles,
  Layers,
  FileCheck
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useLanguage } from '../../../contexts/LanguageContext';
import { db } from '../../../lib/db';
import { Merchant, ShipmentImportRow } from '../../../types';
import { 
  parseSpreadsheetBuffer, 
  processAndValidateRows, 
  generateExcelTemplate,
  exportErrorsToExcel,
  STANDARD_IMPORT_FIELDS,
  autoDetectColumnMapping,
  downloadExcelFile
} from '../../../lib/excelEngine';
import { governorateLabelAr } from '../../../lib/labels.mjs';

interface ExcelImportWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (batch: any) => void;
  preSelectedMerchantId?: string;
}

export const ExcelImportWizard: React.FC<ExcelImportWizardProps> = ({
  isOpen,
  onClose,
  onSuccess,
  preSelectedMerchantId,
}) => {
  const { session } = useAuth();
  const currentCompany = session?.company;
  const currentProfile = session?.profile;
  const { t, language } = useLanguage();
  const isRtl = language === 'ar';

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [selectedMerchantId, setSelectedMerchantId] = useState<string>(preSelectedMerchantId || '');
  const [file, setFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<{ headers: string[]; rawRows: Record<string, any>[] } | null>(null);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [validatedRows, setValidatedRows] = useState<Omit<ShipmentImportRow, 'id' | 'batch_id' | 'company_id' | 'merchant_id' | 'created_at' | 'updated_at'>[]>([]);
  const [validationStats, setValidationStats] = useState({ total: 0, valid: 0, warning: 0, error: 0, duplicates: 0 });
  const [activeFilterTab, setActiveFilterTab] = useState<'all' | 'valid' | 'warning' | 'error'>('all');
  const [editingRowIndex, setEditingRowIndex] = useState<number | null>(null);
  const [editingRowData, setEditingRowData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [autoAssignOnApprove, setAutoAssignOnApprove] = useState(false);
  const [batchNotes, setBatchNotes] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load merchants on open
  useEffect(() => {
    if (!isOpen || !currentCompany?.id) return;
    const fetchMerchants = async () => {
      try {
        const mList = await db.getMerchants(currentCompany.id);
        setMerchants(mList || []);
        if (!selectedMerchantId && mList && mList.length > 0) {
          setSelectedMerchantId(preSelectedMerchantId || mList[0].id);
        }
      } catch (e) {
        console.error('Error fetching merchants:', e);
      }
    };
    fetchMerchants();
  }, [isOpen, currentCompany?.id, preSelectedMerchantId]);

  // Load existing mapping when merchant changes
  useEffect(() => {
    if (!currentCompany?.id || !selectedMerchantId) return;
    const fetchMapping = async () => {
      try {
        const mappingObj = await db.getMerchantImportMapping(currentCompany.id, selectedMerchantId);
        if (mappingObj?.column_mapping && Object.keys(mappingObj.column_mapping).length > 0) {
          setColumnMapping(prev => ({
            ...mappingObj.column_mapping,
            ...prev, // preserve if user already mapped some
          }));
        }
      } catch (e) {
        console.warn('Error loading mapping:', e);
      }
    };
    fetchMapping();
  }, [currentCompany?.id, selectedMerchantId]);

  if (!isOpen) return null;

  // Handle File Selection
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    await processSelectedFile(selectedFile);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const processSelectedFile = async (selectedFile: File) => {
    setErrorMessage(null);
    if (!selectedFile.name.match(/\.(xlsx|xls|csv)$/i)) {
      setErrorMessage('يرجى رفع ملف بصيغة Excel (.xlsx, .xls) أو CSV فقط.');
      return;
    }
    if (selectedFile.size > 15 * 1024 * 1024) {
      setErrorMessage('حجم الملف يتجاوز الحد الأقصى المسموح به (15 ميجابايت).');
      return;
    }

    try {
      setLoading(true);
      setFile(selectedFile);
      const buffer = await selectedFile.arrayBuffer();
      const { headers, rawRows } = parseSpreadsheetBuffer(buffer);

      if (headers.length === 0 || rawRows.length === 0) {
        setErrorMessage('الملف فارغ أو لا يحتوي على صفوف بيانات صالحة.');
        setLoading(false);
        return;
      }

      setParsedData({ headers, rawRows });
      
      let savedMapping = {};
      if (currentCompany?.id && selectedMerchantId) {
        savedMapping = await db.getMerchantImportMapping(currentCompany.id, selectedMerchantId) || {};
      }
      
      const initialMapping = autoDetectColumnMapping(headers, savedMapping);
      setColumnMapping(initialMapping);
      setStep(2);
    } catch (err: any) {
      console.error('Error parsing file:', err);
      setErrorMessage('حدث خطأ أثناء قراءة ملف الإكسيل. يرجى التأكد من سلامة الملف والمحاولة مرة أخرى.');
    } finally {
      setLoading(false);
    }
  };

  // Run validation when moving from Step 2 to Step 3
  const handleProceedToValidation = async () => {
    if (!parsedData || !currentCompany?.id || !selectedMerchantId) return;

    // Check minimum required mappings
    const mappedTargetFields = Object.values(columnMapping);
    const hasName = mappedTargetFields.includes('customer_name');
    const hasPhone = mappedTargetFields.includes('customer_phone');
    const hasAddress = mappedTargetFields.includes('customer_address');
    const hasCod = mappedTargetFields.includes('cod_amount');

    if (!hasName || !hasPhone || !hasAddress || !hasCod) {
      setErrorMessage('يرجى مطابقة الحقول الأساسية المطلوبة: (اسم العميل، رقم الهاتف، العنوان، ومبلغ التحصيل).');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);

      // Save mapping for merchant for future reuse
      await db.saveMerchantImportMapping(currentCompany.id, selectedMerchantId, columnMapping);

      // Fetch existing orders for duplicate check
      const existingOrders = await db.getOrders(currentCompany.id, null, selectedMerchantId);

      // Fetch company shipping pricing explicitly
      const companyPricing = await db.getCompanyShippingPricing(currentCompany.id);

      // Process & Validate rows
      const result = processAndValidateRows({
        rawRows: parsedData.rawRows,
        mapping: columnMapping,
        companyId: currentCompany.id,
        merchantId: selectedMerchantId,
        existingOrders: existingOrders || [],
        shippingPricing: companyPricing
      });

      setValidatedRows(result.rows);
      setValidationStats({
        total: result.rows.length,
        valid: result.totalValid,
        warning: result.totalWarnings,
        error: result.totalErrors,
        duplicates: result.totalDuplicates
      });
      setStep(3);
    } catch (err: any) {
      console.error('Validation error:', err);
      setErrorMessage('حدث خطأ أثناء فحص وتدقيق البيانات.');
    } finally {
      setLoading(false);
    }
  };

  // Inline editing handlers in Step 3
  const startEditingRow = (index: number) => {
    setEditingRowIndex(index);
    setEditingRowData({ ...validatedRows[index] });
  };

  const saveEditingRow = () => {
    if (editingRowIndex === null || !editingRowData) return;

    const updatedList = [...validatedRows];
    
    // Quick revalidate single row
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!editingRowData.customer_name?.trim()) errors.push('اسم العميل مطلوب');
    if (!editingRowData.customer_phone?.trim()) errors.push('رقم الهاتف مطلوب');
    if (!editingRowData.customer_address?.trim()) errors.push('العنوان بالتفصيل مطلوب');
    if (isNaN(Number(editingRowData.cod_amount)) || Number(editingRowData.cod_amount) < 0) errors.push('مبلغ التحصيل غير صحيح');

    const status: 'valid' | 'warning' | 'error' = errors.length > 0 ? 'error' : (warnings.length > 0 || editingRowData.is_duplicate ? 'warning' : 'valid');

    updatedList[editingRowIndex] = {
      ...editingRowData,
      status,
      validation_errors: errors,
      validation_warnings: warnings,
    };

    setValidatedRows(updatedList);

    // Recount stats
    let valid = 0, warning = 0, error = 0, duplicates = 0;
    updatedList.forEach(r => {
      if (r.status === 'valid') valid++;
      else if (r.status === 'warning') warning++;
      else if (r.status === 'error') error++;
      if (r.is_duplicate) duplicates++;
    });

    setValidationStats({
      total: updatedList.length,
      valid: valid + warning,
      warning,
      error,
      duplicates,
    });

    setEditingRowIndex(null);
    setEditingRowData(null);
  };

  const deleteRow = (index: number) => {
    const updatedList = validatedRows.filter((_, idx) => idx !== index);
    setValidatedRows(updatedList);

    let valid = 0, warning = 0, error = 0, duplicates = 0;
    updatedList.forEach(r => {
      if (r.status === 'valid') valid++;
      else if (r.status === 'warning') warning++;
      else if (r.status === 'error') error++;
      if (r.is_duplicate) duplicates++;
    });

    setValidationStats({
      total: updatedList.length,
      valid: valid + warning,
      warning,
      error,
      duplicates,
    });
  };

  // Final Submit to create batch
  const handleFinalSubmit = async (autoApprove: boolean = false) => {
    if (!currentCompany?.id || !selectedMerchantId || !file || validatedRows.length === 0) return;

    try {
      setLoading(true);
      setErrorMessage(null);

      const batchPayload = {
        merchant_id: selectedMerchantId,
        filename: file.name,
        file_size_bytes: file.size,
        uploaded_by_name: currentProfile?.full_name || 'مدير النظام',
        uploaded_by_role: currentProfile?.role || 'admin',
        mapping_used: columnMapping,
        notes: batchNotes,
        rows: validatedRows,
      };

      const createdBatch = await db.createImportBatch(currentCompany.id, batchPayload);

      if (autoApprove && createdBatch?.id) {
        // Immediately approve — this is the step that actually creates shipments.
        const approved = await db.approveAndImportBatch(currentCompany.id, createdBatch.id, {
          reviewerName: currentProfile?.full_name || 'مدير النظام',
          autoAssign: autoAssignOnApprove,
          ignoreDuplicates: true,
        });
        const created = Number(approved?.importedCount ?? approved?.batch?.imported_rows ?? 0);
        setSuccessMessage(`تم اعتماد الدفعة وإضافة ${created} شحنة إلى قائمة الشحنات.`);
      } else {
        // Saved but not approved: nothing has been added to the shipments list yet.
        setSuccessMessage('تم حفظ الدفعة بانتظار المراجعة — الشحنات لسه ما اتضافتش. افتح «استيراد الشحنات» واعتمد الدفعة عشان تتحول لشحنات.');
      }

      onSuccess(createdBatch);
      setTimeout(() => {
        onClose();
      }, 1600);
    } catch (err: any) {
      console.error('Final submit error:', err);
      setErrorMessage(err.message || 'حدث خطأ أثناء حفظ دفعة الشحنات.');
    } finally {
      setLoading(false);
    }
  };

  const selectedMerchant = merchants.find(m => m.id === selectedMerchantId);

  // Filtered rows for Step 3 grid
  const filteredRows = validatedRows.filter(r => {
    if (activeFilterTab === 'valid') return r.status === 'valid';
    if (activeFilterTab === 'warning') return r.status === 'warning' || r.is_duplicate;
    if (activeFilterTab === 'error') return r.status === 'error';
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl my-8 overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">استيراد الشحنات الذكي من ملف Excel</h2>
              <p className="text-xs text-indigo-200/80">رفع دفعات الشحنات ومطابقة الأعمدة والتدقيق الفوري</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-medium">
          <div className={`flex items-center gap-2 ${step >= 1 ? 'text-indigo-600 font-bold' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step >= 1 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>1</span>
            <span>اختيار الملف والتاجر</span>
          </div>
          <div className="w-8 h-px bg-slate-300"></div>
          <div className={`flex items-center gap-2 ${step >= 2 ? 'text-indigo-600 font-bold' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step >= 2 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>2</span>
            <span>مطابقة الأعمدة</span>
          </div>
          <div className="w-8 h-px bg-slate-300"></div>
          <div className={`flex items-center gap-2 ${step >= 3 ? 'text-indigo-600 font-bold' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step >= 3 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>3</span>
            <span>الفحص والتدقيق المباشر</span>
          </div>
          <div className="w-8 h-px bg-slate-300"></div>
          <div className={`flex items-center gap-2 ${step >= 4 ? 'text-indigo-600 font-bold' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step >= 4 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>4</span>
            <span>الاعتماد والإنشاء</span>
          </div>
        </div>

        {/* Error / Success Notifications */}
        {errorMessage && (
          <div className="mx-6 mt-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-500" />
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="mx-6 mt-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-sm flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-500" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1">
          
          {/* ================= STEP 1: Upload & Select Merchant ================= */}
          {step === 1 && (
            <div className="space-y-6">
              
              {/* Merchant Selection */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-2">
                  التاجر / المتجر صاحب الشحنات <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedMerchantId}
                  onChange={(e) => setSelectedMerchantId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  <option value="">-- اختر المتجر --</option>
                  {merchants.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.store_name} ({m.owner_name} - {m.phone})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 mt-1">سيتم حفظ نموذج المطابقة تلقائياً وتخصيصه لهذا المتجر</p>
              </div>

              {/* Template Download Box */}
              <div className="p-4 bg-indigo-50/60 border border-indigo-100 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-600">
                    <Download className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-indigo-950">هل ترغب في استخدام نموذج Excel الرسمي المعتمد؟</h4>
                    <p className="text-xs text-indigo-700/80">نموذج جاهز يحتوي على أسماء المحافظات المصرية وصيغ الأرقام وأمثلة توضيحية</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const buffer = generateExcelTemplate(selectedMerchant?.store_name || 'DELIXA_Standard');
                    downloadExcelFile(buffer, 'DELIXA_Smart_Bulk_Import_Template.xlsx');
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل النموذج</span>
                </button>
              </div>

              {/* File Dropzone */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-2">
                  ملف الشحنات (.xlsx, .xls, .csv) <span className="text-rose-500">*</span>
                </label>
                
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileChange} 
                  accept=".xlsx,.xls,.csv" 
                  className="hidden" 
                />

                <div 
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-indigo-500 bg-slate-50/50 hover:bg-indigo-50/20 rounded-2xl p-10 flex flex-col items-center justify-center text-center cursor-pointer transition-all group"
                >
                  <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-sm">
                    <UploadCloud className="w-8 h-8" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 mb-1">
                    اسحب وأفلت ملف الشحنات هنا، أو اضغط للاختيار
                  </h3>
                  <p className="text-xs text-slate-500 max-w-sm mb-3">
                    يدعم جميع ملفات Excel بجميع أنواع الترويسات والأعمدة، سيقوم النظام بالتعرف عليها تلقائياً.
                  </p>
                  <span className="inline-block px-3 py-1 bg-white border border-slate-200 rounded-full text-xs font-semibold text-slate-600 shadow-2xs">
                    الحد الأقصى للحجم: 15 ميجابايت
                  </span>
                </div>
              </div>

            </div>
          )}

          {/* ================= STEP 2: Column Mapping ================= */}
          {step === 2 && parsedData && (
            <div className="space-y-6">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">مطابقة أعمدة الملف مع حقول DELIXA</h4>
                  <p className="text-xs text-slate-500">تم التعرف على أعمدة الملف تلقائياً. يمكنك تعديل أو تصحيح المطابقة حسب الرغبة.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600">المتجر:</span>
                  <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-bold border border-indigo-100">
                    {selectedMerchant?.store_name}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {STANDARD_IMPORT_FIELDS.map((field) => {
                  const currentMappedHeader = Object.keys(columnMapping).find(
                    key => columnMapping[key] === field.key
                  ) || '';

                  return (
                    <div 
                      key={field.key} 
                      className={`p-3.5 rounded-xl border transition-all ${
                        currentMappedHeader 
                          ? 'bg-white border-slate-200 shadow-2xs' 
                          : field.required 
                            ? 'bg-rose-50/40 border-rose-200' 
                            : 'bg-slate-50/50 border-slate-200 opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          {isRtl ? field.labelAr : field.labelEn}
                          {field.required && <span className="text-rose-500 font-bold">*</span>}
                        </span>
                        {currentMappedHeader ? (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Check className="w-3 h-3" /> تم المطابقة
                          </span>
                        ) : field.required ? (
                          <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full">
                            مطلوب
                          </span>
                        ) : null}
                      </div>

                      <select
                        value={currentMappedHeader}
                        onChange={(e) => {
                          const newHeader = e.target.value;
                          const updated = { ...columnMapping };
                          // Clear previous mapping for this field
                          Object.keys(updated).forEach(k => {
                            if (updated[k] === field.key) delete updated[k];
                          });
                          if (newHeader) {
                            updated[newHeader] = field.key;
                          }
                          setColumnMapping(updated);
                        }}
                        className={`w-full px-3 py-2 text-xs rounded-lg border focus:ring-2 focus:ring-indigo-500 focus:outline-none ${
                          currentMappedHeader ? 'border-slate-300 bg-white font-semibold text-slate-800' : 'border-dashed border-slate-300 bg-slate-50 text-slate-500'
                        }`}
                      >
                        <option value="">-- غير مخصص --</option>
                        {parsedData.headers.map((hdr) => (
                          <option key={hdr} value={hdr}>
                            عمود: "{hdr}"
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              {/* Sample Raw Data Preview */}
              <div>
                <h5 className="text-xs font-bold text-slate-700 mb-2">معاينة أول 3 صفوف من الملف الأصلي:</h5>
                <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-48 text-xs">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-slate-100 text-slate-700 sticky top-0">
                      <tr>
                        {parsedData.headers.map((h, i) => (
                          <th key={i} className="p-2 border-b border-slate-200 font-bold whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-600">
                      {parsedData.rawRows.slice(0, 3).map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          {parsedData.headers.map((h, i) => (
                            <td key={i} className="p-2 whitespace-nowrap">{String(row[h] || '')}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 3: Live Validation & Interactive Data Grid ================= */}
          {step === 3 && (
            <div className="space-y-5">
              
              {/* Summary Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <span className="text-xs text-slate-500 font-medium block">إجمالي الصفوف</span>
                  <span className="text-xl font-extrabold text-slate-800">{validationStats.total}</span>
                </div>
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3 text-center">
                  <span className="text-xs text-emerald-700 font-medium block">جاهزة للاستيراد</span>
                  <span className="text-xl font-extrabold text-emerald-700">{validationStats.valid}</span>
                </div>
                <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3 text-center">
                  <span className="text-xs text-amber-700 font-medium block">تحذيرات / تكرار</span>
                  <span className="text-xl font-extrabold text-amber-700">{validationStats.warning}</span>
                </div>
                <div className="bg-rose-50/60 border border-rose-200 rounded-xl p-3 text-center">
                  <span className="text-xs text-rose-700 font-medium block">صفوف بها أخطاء</span>
                  <span className="text-xl font-extrabold text-rose-700">{validationStats.error}</span>
                </div>
                <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3 text-center">
                  <span className="text-xs text-indigo-700 font-medium block">نسبة الجاهزية</span>
                  <span className="text-xl font-extrabold text-indigo-700">
                    {validationStats.total > 0 ? Math.round((validationStats.valid / validationStats.total) * 100) : 0}%
                  </span>
                </div>
              </div>

              {/* Filter Tabs & Quick Error Export */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setActiveFilterTab('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      activeFilterTab === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    الكل ({validatedRows.length})
                  </button>
                  <button
                    onClick={() => setActiveFilterTab('valid')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      activeFilterTab === 'valid' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    سليمة بدون تحذير ({validationStats.valid - validationStats.warning})
                  </button>
                  <button
                    onClick={() => setActiveFilterTab('warning')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      activeFilterTab === 'warning' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                    }`}
                  >
                    التحذيرات / التكرار ({validationStats.warning})
                  </button>
                  <button
                    onClick={() => setActiveFilterTab('error')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      activeFilterTab === 'error' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    الأخطاء فقط ({validationStats.error})
                  </button>
                </div>

                {validationStats.error > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const buffer = exportErrorsToExcel(validatedRows as any, file?.name || 'shipments');
                      downloadExcelFile(buffer, `Errors_${file?.name || 'shipments'}.xlsx`);
                    }}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تصدير تقرير الأخطاء Excel</span>
                  </button>
                )}
              </div>

              {/* Data Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-right text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 z-10">
                      <tr>
                        <th className="p-2.5 border-b border-slate-200 w-10">#</th>
                        <th className="p-2.5 border-b border-slate-200">الحالة</th>
                        <th className="p-2.5 border-b border-slate-200">كود الشحنة</th>
                        <th className="p-2.5 border-b border-slate-200">العميل</th>
                        <th className="p-2.5 border-b border-slate-200">الهاتف</th>
                        <th className="p-2.5 border-b border-slate-200">المحافظة والمنطقة</th>
                        <th className="p-2.5 border-b border-slate-200">العنوان</th>
                        <th className="p-2.5 border-b border-slate-200">الإجمالي</th>
                        <th className="p-2.5 border-b border-slate-200">ملاحظات / أخطاء</th>
                        <th className="p-2.5 border-b border-slate-200 text-center w-20">تحكم</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="p-8 text-center text-slate-400 font-medium">
                            لا توجد صفوف تطابق الفلتر المحدد.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row, idx) => {
                          const originalIdx = validatedRows.indexOf(row);
                          const isEditing = editingRowIndex === originalIdx;

                          return (
                            <tr 
                              key={originalIdx} 
                              className={`hover:bg-slate-50/80 transition-colors ${
                                row.status === 'error' ? 'bg-rose-50/30' : row.status === 'warning' ? 'bg-amber-50/20' : ''
                              }`}
                            >
                              <td className="p-2.5 font-bold text-slate-500">{row.row_index}</td>
                              
                              <td className="p-2.5 whitespace-nowrap">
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

                              {/* External ID */}
                              <td className="p-2.5 font-mono text-slate-700">
                                {isEditing ? (
                                  <input 
                                    type="text" 
                                    value={editingRowData.external_order_id || ''} 
                                    onChange={e => setEditingRowData({ ...editingRowData, external_order_id: e.target.value })} 
                                    className="p-1 border rounded w-24 text-xs" 
                                  />
                                ) : (
                                  row.external_order_id || '-'
                                )}
                              </td>

                              {/* Customer Name */}
                              <td className="p-2.5 font-medium text-slate-900">
                                {isEditing ? (
                                  <input 
                                    type="text" 
                                    value={editingRowData.customer_name} 
                                    onChange={e => setEditingRowData({ ...editingRowData, customer_name: e.target.value })} 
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
                                    value={editingRowData.customer_phone} 
                                    onChange={e => setEditingRowData({ ...editingRowData, customer_phone: e.target.value })} 
                                    className="p-1 border rounded w-28 text-xs font-mono" 
                                  />
                                ) : (
                                  row.customer_phone
                                )}
                              </td>

                              {/* Governorate & City */}
                              <td className="p-2.5 text-slate-700">
                                {isEditing ? (
                                  <div className="space-y-1">
                                    <input 
                                      type="text" 
                                      value={editingRowData.governorate} 
                                      onChange={e => setEditingRowData({ ...editingRowData, governorate: e.target.value })} 
                                      className="p-1 border rounded w-28 text-xs" 
                                      placeholder="المحافظة"
                                    />
                                    <input 
                                      type="text" 
                                      value={editingRowData.city_area} 
                                      onChange={e => setEditingRowData({ ...editingRowData, city_area: e.target.value })} 
                                      className="p-1 border rounded w-28 text-xs" 
                                      placeholder="المدينة / المنطقة"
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
                                    value={editingRowData.customer_address} 
                                    onChange={e => setEditingRowData({ ...editingRowData, customer_address: e.target.value })} 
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
                                    value={editingRowData.cod_amount} 
                                    onChange={e => setEditingRowData({ ...editingRowData, cod_amount: e.target.value })} 
                                    className="p-1 border rounded w-20 text-xs font-bold" 
                                  />
                                ) : (
                                  <>
                                    <div>{row.cod_amount} ج.م</div>
                                    <div className="text-[9px] text-slate-500 font-normal mt-0.5 whitespace-nowrap">
                                      شامل {row.shipping_fee} ج.م شحن
                                    </div>
                                  </>
                                )}
                              </td>

                              {/* Errors & Warnings */}
                              <td className="p-2.5">
                                {row.validation_errors.length > 0 && (
                                  <div className="text-[11px] text-rose-600 font-medium">
                                    {row.validation_errors.join(' • ')}
                                  </div>
                                )}
                                {row.validation_warnings.length > 0 && (
                                  <div className="text-[11px] text-amber-600 font-medium">
                                    {row.validation_warnings.join(' • ')}
                                  </div>
                                )}
                                {row.is_duplicate && (
                                  <div className="text-[11px] text-amber-700 font-semibold">
                                    {row.duplicate_reason || 'احتمال تكرار شحنة سابقة'}
                                  </div>
                                )}
                                {row.validation_errors.length === 0 && row.validation_warnings.length === 0 && !row.is_duplicate && (
                                  <span className="text-[11px] text-slate-400">لا توجد ملاحظات</span>
                                )}
                              </td>

                              {/* Actions */}
                              <td className="p-2.5 text-center whitespace-nowrap">
                                {isEditing ? (
                                  <div className="flex items-center justify-center gap-1">
                                    <button 
                                      onClick={saveEditingRow} 
                                      className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-700"
                                      title="حفظ التعديل"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => setEditingRowIndex(null)} 
                                      className="p-1 bg-slate-200 text-slate-700 rounded hover:bg-slate-300"
                                      title="إلغاء"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-center gap-1">
                                    <button 
                                      onClick={() => startEditingRow(originalIdx)} 
                                      className="p-1 text-slate-500 hover:text-indigo-600 rounded hover:bg-indigo-50"
                                      title="تعديل السطر"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button 
                                      onClick={() => deleteRow(originalIdx)} 
                                      className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                                      title="حذف السطر"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* ================= STEP 4: Review & Final Submit ================= */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                  <FileCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-emerald-950">الدفعة جاهزة للحفظ في النظام</h3>
                  <p className="text-xs text-emerald-800">
                    تم تدقيق عدد <span className="font-bold">{validatedRows.length}</span> شحنة لمتجر <span className="font-bold">{selectedMerchant?.store_name}</span>.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">ملخص الدفعة</h4>
                  <div className="flex justify-between text-sm py-1 border-b border-slate-200/60">
                    <span className="text-slate-600">اسم الملف:</span>
                    <span className="font-bold text-slate-900 font-mono">{file?.name}</span>
                  </div>
                  <div className="flex justify-between text-sm py-1 border-b border-slate-200/60">
                    <span className="text-slate-600">التاجر:</span>
                    <span className="font-bold text-slate-900">{selectedMerchant?.store_name}</span>
                  </div>
                  <div className="flex justify-between text-sm py-1 border-b border-slate-200/60">
                    <span className="text-slate-600">الشحنات الصالحة:</span>
                    <span className="font-bold text-emerald-700">{validationStats.valid}</span>
                  </div>
                  <div className="flex justify-between text-sm py-1">
                    <span className="text-slate-600">شحنات بها أخطاء:</span>
                    <span className="font-bold text-rose-700">{validationStats.error}</span>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">خيارات الحفظ والاعتماد</h4>
                  
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={autoAssignOnApprove} 
                      onChange={e => setAutoAssignOnApprove(e.target.checked)} 
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500" 
                    />
                    <span className="text-xs font-bold text-slate-800">
                      تعيين فوري وتلقائي للمناديب المتاحين حسب المنطقة
                    </span>
                  </label>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات على هذه الدفعة (اختياري)</label>
                    <textarea 
                      rows={2} 
                      value={batchNotes} 
                      onChange={e => setBatchNotes(e.target.value)} 
                      placeholder="مثال: دفعة طلبيات موسم الصيف..." 
                      className="w-full p-2 text-xs border rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

            </div>
          )}

        </div>

        {/* Modal Footer Controls */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div>
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((prev) => (prev - 1) as any)}
                disabled={loading}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-2"
              >
                <ArrowRight className="w-4 h-4" />
                <span>السابق</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-colors"
            >
              إلغاء
            </button>

            {step === 1 && (
              <button
                type="button"
                disabled={!selectedMerchantId || !file || loading}
                onClick={() => setStep(2)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
              >
                <span>متابعة لمطابقة الأعمدة</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {step === 2 && (
              <button
                type="button"
                disabled={loading}
                onClick={handleProceedToValidation}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>فحص وتدقيق البيانات</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
              >
                <span>متابعة للحفظ والاعتماد</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {step === 4 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleFinalSubmit(false)}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
                >
                  {loading && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>حفظ كدفعة بانتظار المراجعة</span>
                </button>

                <button
                  type="button"
                  disabled={loading || validationStats.valid === 0}
                  onClick={() => handleFinalSubmit(true)}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 shadow-sm"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>اعتماد وتحويل لشحنات فوراً</span>
                </button>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
