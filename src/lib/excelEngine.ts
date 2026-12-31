import * as XLSX from 'xlsx';
import { ShipmentImportRow, ShipmentImportRowStatus, ShippingPricingSettings } from '../types';

/**
 * Downloads a Uint8Array as an Excel file (.xlsx)
 */
export function downloadExcelFile(buffer: Uint8Array, filename: string) {
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const EGYPT_GOVERNORATES = [
  'القاهرة (Cairo)',
  'الجيزة (Giza)',
  'الإسكندرية (Alexandria)',
  'القليوبية (Qalyubia)',
  'الشرقية (Sharqia)',
  'الدقهلية (Dakahlia)',
  'الغربية (Gharbia)',
  'المنوفية (Monufia)',
  'البحيرة (Beheira)',
  'دمياط (Damietta)',
  'بورسعيد (Port Said)',
  'الإسماعيلية (Ismailia)',
  'السويس (Suez)',
  'كفر الشيخ (Kafr El Sheikh)',
  'الفيوم (Fayoum)',
  'بني سويف (Beni Suef)',
  'المنيا (Minya)',
  'أسيوط (Asyut)',
  'سوهاج (Sohag)',
  'قنا (Qena)',
  'الأقصر (Luxor)',
  'أسوان (Aswan)',
  'البحر الأحمر (Red Sea)',
  'مطروح (Matrouh)',
  'شمال سيناء (North Sinai)',
  'جنوب سيناء (South Sinai)',
  'الوادي الجديد (New Valley)',
];

export interface StandardFieldDef {
  key: string;
  labelAr: string;
  labelEn: string;
  required: boolean;
  synonyms: string[];
  example: string;
  description: string;
}

export const STANDARD_IMPORT_FIELDS: StandardFieldDef[] = [
  {
    key: 'external_order_id',
    labelAr: 'رقم الشحنة لدى المتجر',
    labelEn: 'Store Order Ref / ID',
    required: false,
    synonyms: ['رقم الشحنة', 'كود الطلب', 'رقم الطلب', 'order id', 'order_id', 'order ref', 'ref', 'reference', 'code', 'id', 'رقم الشحنة لدى المتجر', 'كود الشحنة'],
    example: 'ORD-9821',
    description: 'كود الشحنة الفريد الخاص بمتجرك (اختياري)',
  },
  {
    key: 'customer_name',
    labelAr: 'اسم العميل',
    labelEn: 'Customer Name',
    required: true,
    synonyms: ['اسم العميل', 'الاسم', 'العميل', 'المستلم', 'اسم المستلم', 'name', 'customer', 'customer name', 'recipient', 'client name'],
    example: 'محمود عبد الرحمن',
    description: 'الاسم الكامل للعميل المستلم',
  },
  {
    key: 'customer_phone',
    labelAr: 'رقم الهاتف الأساسي',
    labelEn: 'Primary Phone',
    required: true,
    synonyms: ['رقم الهاتف', 'الهاتف', 'الموبايل', 'رقم الموبايل', 'تليفون', 'تلفون', 'موبايل', 'جوال', 'رقم التليفون', 'رقم الجوال', 'phone', 'mobile', 'phone number', 'customer phone', 'mobile number', 'tel', 'phone 1'],
    example: '01012345678',
    description: 'رقم هاتف محمول مصري صحيح مكون من 11 رقماً (010, 011, 012, 015)',
  },
  {
    key: 'alternative_phone',
    labelAr: 'رقم هاتف بديل',
    labelEn: 'Alternative Phone',
    required: false,
    synonyms: ['رقم هاتف بديل', 'هاتف آخر', 'موبايل بديل', 'تليفون ارضي', 'phone 2', 'alt phone', 'second phone', 'alternate phone'],
    example: '01198765432',
    description: 'رقم هاتف إضافي للتواصل في حال تعذر الأول (اختياري)',
  },
  {
    key: 'governorate',
    labelAr: 'المحافظة',
    labelEn: 'Governorate',
    required: true,
    synonyms: ['المحافظة', 'محافظة', 'governorate', 'gov', 'state', 'region', 'province'],
    example: 'القاهرة (Cairo)',
    description: 'المحافظة المصرية (مثل: القاهرة، الجيزة، الإسكندرية...)',
  },
  {
    key: 'city_area',
    labelAr: 'المنطقة / المدينة',
    labelEn: 'City / Area',
    required: false,
    synonyms: ['المنطقة', 'المدينة', 'الحي', 'المنطقه', 'city', 'area', 'zone', 'district', 'town'],
    example: 'مدينة نصر',
    description: 'الحي أو المنطقة السكنية',
  },
  {
    key: 'customer_address',
    labelAr: 'العنوان بالتفصيل',
    labelEn: 'Detailed Address',
    required: true,
    synonyms: ['العنوان', 'العنوان بالتفصيل', 'عنوان العميل', 'عنوان المستلم', 'address', 'detailed address', 'street', 'customer address'],
    example: 'شارع مصطفى النحاس - عمارة 14 - الدور 4 شقة 8',
    description: 'اسم الشارع ورقم العقار والدور والشقة',
  },
  {
    key: 'customer_landmark',
    labelAr: 'أقرب علامة مميزة',
    labelEn: 'Landmark',
    required: false,
    synonyms: ['علامة مميزة', 'اقرب علامة', 'علامه مميزه', 'landmark', 'near to'],
    example: 'بجوار صيدلية العزبي',
    description: 'أقرب مكان مشهور لتسهيل وصول المندوب',
  },
  {
    key: 'cod_amount',
    labelAr: 'إجمالي الطلب (الشحن يُضاف تلقائيًا حسب المحافظة)',
    labelEn: 'Order Value (Shipping auto-calculated)',
    required: true,
    synonyms: ['مبلغ التحصيل', 'المبلغ', 'القيمة', 'قيمة الشحنة', 'سعر الاوردر', 'المطلوب تحصيله', 'cod', 'cod amount', 'amount', 'total', 'price', 'order amount', 'cash'],
    example: '450',
    description: 'قيمة الطلب فقط بالجنيه المصري (النظام سيضيف تكلفة الشحن تلقائياً)',
  },
  {
    key: 'delivery_date',
    labelAr: 'تاريخ التوصيل المقترح',
    labelEn: 'Delivery Date',
    required: false,
    synonyms: ['تاريخ التوصيل', 'تاريخ التسليم', 'التاريخ', 'delivery date', 'date', 'scheduled date'],
    example: new Date().toISOString().split('T')[0],
    description: 'تاريخ التسليم المطلوب (صيغة: YYYY-MM-DD)',
  },
  {
    key: 'notes',
    labelAr: 'ملاحظات وتوجيهات الشحنة',
    labelEn: 'Shipment Notes',
    required: false,
    synonyms: ['ملاحظات', 'تعليمات', 'ملاحظة', 'notes', 'comments', 'remarks', 'special instructions'],
    example: 'العميل يطلب المعاينة قبل الاستلام',
    description: 'أي تعليمات خاصة للمندوب أو خدمة العملاء',
  },
];

/**
 * Clean and convert Eastern Arabic numerals (٠-٩) and Urdu/Persian numerals to standard ASCII (0-9)
 */
export function normalizeDigits(input: string | number | undefined | null): string {
  if (input === null || input === undefined) return '';
  const str = String(input).trim();
  const arabicNumerals = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const persianNumerals = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  
  let result = str;
  for (let i = 0; i < 10; i++) {
    result = result.split(arabicNumerals[i]).join(String(i));
    result = result.split(persianNumerals[i]).join(String(i));
  }
  return result;
}

/**
 * Validate and format Egyptian mobile phone numbers
 */
export function formatEgyptianPhone(raw: string | number | undefined | null): {
  isValid: boolean;
  cleanPhone: string;
  error?: string;
} {
  if (!raw) return { isValid: false, cleanPhone: '', error: 'رقم الهاتف مطلوب' };
  
  let cleaned = normalizeDigits(raw)
    .replace(/[\s\-\(\)\.\/\\]/g, '')
    .replace(/^\+20/, '0')
    .replace(/^0020/, '0')
    .replace(/^20(?=1[0-9]{9}$)/, '0');

  if (cleaned.startsWith('1') && cleaned.length === 10) {
    cleaned = '0' + cleaned;
  }

  // Egyptian mobile format: 010, 011, 012, 015 followed by 8 digits
  const egMobileRegex = /^01[0125][0-9]{8}$/;
  if (egMobileRegex.test(cleaned)) {
    return { isValid: true, cleanPhone: cleaned };
  }

  // Landline formats: 02, 03, 013, etc. or international
  if (/^0[2-9][0-9]{7,8}$/.test(cleaned)) {
    return { isValid: true, cleanPhone: cleaned };
  }

  return {
    isValid: false,
    cleanPhone: cleaned,
    error: 'رقم الهاتف غير صحيح (يجب أن يبدأ بـ 010 أو 011 أو 012 أو 015 ويتكون من 11 رقماً)',
  };
}

/**
 * Normalize Governorate string to match canonical list
 */
export function normalizeGovernorate(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return 'القاهرة (Cairo)';
  const s = raw.trim().toLowerCase();

  const mappings: Record<string, string> = {
    cairo: 'القاهرة (Cairo)',
    'القاهرة': 'القاهرة (Cairo)',
    'القاهره': 'القاهرة (Cairo)',
    'مصر': 'القاهرة (Cairo)',
    'cai': 'القاهرة (Cairo)',
    
    giza: 'الجيزة (Giza)',
    'الجيزة': 'الجيزة (Giza)',
    'الجيزه': 'الجيزة (Giza)',
    'giz': 'الجيزة (Giza)',
    
    alexandria: 'الإسكندرية (Alexandria)',
    alex: 'الإسكندرية (Alexandria)',
    'الإسكندرية': 'الإسكندرية (Alexandria)',
    'الاسكندرية': 'الإسكندرية (Alexandria)',
    'الاسكندريه': 'الإسكندرية (Alexandria)',
    'اسكندرية': 'الإسكندرية (Alexandria)',
    'اسكندريه': 'الإسكندرية (Alexandria)',

    qalyubia: 'القليوبية (Qalyubia)',
    'القليوبية': 'القليوبية (Qalyubia)',
    'القليوبيه': 'القليوبية (Qalyubia)',
    'قليوبية': 'القليوبية (Qalyubia)',
    'بنها': 'القليوبية (Qalyubia)',

    sharqia: 'الشرقية (Sharqia)',
    'الشرقية': 'الشرقية (Sharqia)',
    'الشرقيه': 'الشرقية (Sharqia)',
    'الزقازيق': 'الشرقية (Sharqia)',

    dakahlia: 'الدقهلية (Dakahlia)',
    'الدقهلية': 'الدقهلية (Dakahlia)',
    'الدقهليه': 'الدقهلية (Dakahlia)',
    'المنصورة': 'الدقهلية (Dakahlia)',
    'المنصوره': 'الدقهلية (Dakahlia)',

    gharbia: 'الغربية (Gharbia)',
    'الغربية': 'الغربية (Gharbia)',
    'الغربيه': 'الغربية (Gharbia)',
    'طنطا': 'الغربية (Gharbia)',

    monufia: 'المنوفية (Monufia)',
    'المنوفية': 'المنوفية (Monufia)',
    'المنوفيه': 'المنوفية (Monufia)',
    'شبين الكوم': 'المنوفية (Monufia)',

    beheira: 'البحيرة (Beheira)',
    'البحيرة': 'البحيرة (Beheira)',
    'البحيره': 'البحيرة (Beheira)',
    'دمنهور': 'البحيرة (Beheira)',

    damietta: 'دمياط (Damietta)',
    'دمياط': 'دمياط (Damietta)',

    'port said': 'بورسعيد (Port Said)',
    'بورسعيد': 'بورسعيد (Port Said)',

    ismailia: 'الإسماعيلية (Ismailia)',
    'الإسماعيلية': 'الإسماعيلية (Ismailia)',
    'الاسماعيلية': 'الإسماعيلية (Ismailia)',
    'الاسماعيليه': 'الإسماعيلية (Ismailia)',

    suez: 'السويس (Suez)',
    'السويس': 'السويس (Suez)',

    'kafr el sheikh': 'كفر الشيخ (Kafr El Sheikh)',
    'كفر الشيخ': 'كفر الشيخ (Kafr El Sheikh)',

    fayoum: 'الفيوم (Fayoum)',
    'الفيوم': 'الفيوم (Fayoum)',

    'beni suef': 'بني سويف (Beni Suef)',
    'بني سويف': 'بني سويف (Beni Suef)',

    minya: 'المنيا (Minya)',
    'المنيا': 'المنيا (Minya)',

    asyut: 'أسيوط (Asyut)',
    'أسيوط': 'أسيوط (Asyut)',
    'اسيوط': 'أسيوط (Asyut)',

    sohag: 'سوهاج (Sohag)',
    'سوهاج': 'سوهاج (Sohag)',

    qena: 'قنا (Qena)',
    'قنا': 'قنا (Qena)',

    luxor: 'الأقصر (Luxor)',
    'الأقصر': 'الأقصر (Luxor)',
    'الاقصر': 'الأقصر (Luxor)',

    aswan: 'أسوان (Aswan)',
    'أسوان': 'أسوان (Aswan)',
    'اسوان': 'أسوان (Aswan)',

    'red sea': 'البحر الأحمر (Red Sea)',
    'البحر الأحمر': 'البحر الأحمر (Red Sea)',
    'الغردقة': 'البحر الأحمر (Red Sea)',

    matrouh: 'مطروح (Matrouh)',
    'مطروح': 'مطروح (Matrouh)',
    'مرسى مطروح': 'مطروح (Matrouh)',

    'north sinai': 'شمال سيناء (North Sinai)',
    'شمال سيناء': 'شمال سيناء (North Sinai)',

    'south sinai': 'جنوب سيناء (South Sinai)',
    'جنوب سيناء': 'جنوب سيناء (South Sinai)',
    'شرم الشيخ': 'جنوب سيناء (South Sinai)',

    'new valley': 'الوادي الجديد (New Valley)',
    'الوادي الجديد': 'الوادي الجديد (New Valley)',
  };

  for (const [key, canonical] of Object.entries(mappings)) {
    if (s.includes(key)) return canonical;
  }

  // Exact check in EGYPT_GOVERNORATES
  const match = EGYPT_GOVERNORATES.find(g => g.toLowerCase().includes(s) || s.includes(g.split(' ')[0].toLowerCase()));
  return match || 'القاهرة (Cairo)';
}

/**
 * Format Excel date or text date into standard YYYY-MM-DD
 */
export function normalizeDate(raw: any): string {
  if (!raw) {
    return new Date().toISOString().split('T')[0];
  }

  if (typeof raw === 'number') {
    // Excel serial date number
    try {
      const date = new Date((raw - (25567 + 2)) * 86400 * 1000);
      if (!isNaN(date.getTime())) {
        return date.toISOString().split('T')[0];
      }
    } catch {
      // fallback
    }
  }

  const str = normalizeDigits(String(raw)).trim();
  
  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const ddmmyyyy = str.match(/^(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{4})/);
  if (ddmmyyyy) {
    const d = ddmmyyyy[1].padStart(2, '0');
    const m = ddmmyyyy[2].padStart(2, '0');
    const y = ddmmyyyy[3];
    return `${y}-${m}-${d}`;
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return new Date().toISOString().split('T')[0];
}

/**
 * Auto-detect mapping between uploaded file header columns and standard DELIXA fields
 */
export function autoDetectColumnMapping(headers: string[], savedMapping?: Record<string, string>): Record<string, string> {
  const mapping: Record<string, string> = {};

  // If saved mapping exists and matches headers, prioritize it
  if (savedMapping) {
    for (const [header, fieldKey] of Object.entries(savedMapping)) {
      if (headers.includes(header)) {
        mapping[header] = fieldKey;
      }
    }
  }

  const assignedFields = new Set<string>(Object.values(mapping));

  headers.forEach(header => {
    if (mapping[header]) return;

    const cleanHeader = header.trim().toLowerCase();

    for (const field of STANDARD_IMPORT_FIELDS) {
      if (assignedFields.has(field.key)) continue;

      const directMatch = cleanHeader === field.labelAr.toLowerCase() ||
        cleanHeader === field.labelEn.toLowerCase() ||
        cleanHeader === field.key.toLowerCase();

      const synonymMatch = field.synonyms.some(syn => {
        const cleanSyn = syn.toLowerCase();
        return cleanHeader === cleanSyn || cleanHeader.includes(cleanSyn);
      });

      if (directMatch || synonymMatch) {
        mapping[header] = field.key;
        assignedFields.add(field.key);
        break;
      }
    }
  });

  return mapping;
}

/**
 * Parse an Excel/CSV file ArrayBuffer and extract raw rows and headers
 */
export function parseSpreadsheetBuffer(buffer: ArrayBuffer | Uint8Array): {
  headers: string[];
  rawRows: Record<string, any>[];
  sheetNames: string[];
} {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  // An .xlsx is a zip; a .csv is text. SheetJS decodes CSV bytes with a legacy
  // codepage by default, which turns Arabic headers into mojibake and breaks
  // the column mapping. Decode CSV as UTF-8 and fall back to windows-1256 for
  // files exported by old Arabic Excel versions.
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  let workbook;
  if (isZip) {
    workbook = XLSX.read(bytes, { type: 'array', cellDates: true });
  } else {
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder('windows-1256').decode(bytes);
    }
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    workbook = XLSX.read(text, { type: 'string', cellDates: true });
  }
  const firstSheetName = workbook.SheetNames[0] || 'Sheet1';
  const worksheet = workbook.Sheets[firstSheetName];

  if (!worksheet) {
    throw new Error('الملف فارغ أو لا يحتوي على أوراق عمل صالحة');
  }

  // Convert to array of arrays first to inspect header row
  const data: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

  if (data.length === 0) {
    throw new Error('ورقة العمل المحددة فارغة');
  }

  // Find first non-empty row as header
  let headerRowIndex = 0;
  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (row && row.some((cell: any) => String(cell).trim().length > 0)) {
      headerRowIndex = i;
      break;
    }
  }

  const headerRow = data[headerRowIndex] || [];
  const headers = headerRow.map((cell: any, idx: number) => {
    const s = String(cell || '').trim();
    return s || `عمود_${idx + 1}`;
  });

  const rawRows: Record<string, any>[] = [];
  for (let i = headerRowIndex + 1; i < data.length; i++) {
    const rowData = data[i];
    if (!rowData || !rowData.some((cell: any) => String(cell).trim().length > 0)) {
      continue; // skip empty row
    }

    const rowObj: Record<string, any> = {};
    headers.forEach((header, colIdx) => {
      rowObj[header] = rowData[colIdx] !== undefined ? rowData[colIdx] : '';
    });
    rawRows.push(rowObj);
  }

  return {
    headers,
    rawRows,
    sheetNames: workbook.SheetNames,
  };
}

/**
 * Validate and transform raw rows into DELIXA ShipmentImportRow objects
 */
export function processAndValidateRows(params: {
  rawRows: Record<string, any>[];
  mapping: Record<string, string>;
  companyId: string;
  merchantId: string;
  batchId?: string;
  existingOrders?: { external_order_id?: string; customer_phone: string; customer_address: string }[];
  shippingPricing?: ShippingPricingSettings;
}): {
  rows: ShipmentImportRow[];
  totalValid: number;
  totalErrors: number;
  totalWarnings: number;
  totalDuplicates: number;
} {
  const { rawRows, mapping, companyId, merchantId, batchId = 'temp-batch', existingOrders = [], shippingPricing } = params;

  const seenInFileExternalIds = new Set<string>();
  const seenInFilePhoneAddress = new Set<string>();

  const processedRows: ShipmentImportRow[] = [];
  let totalValid = 0;
  let totalErrors = 0;
  let totalWarnings = 0;
  let totalDuplicates = 0;

  rawRows.forEach((raw, idx) => {
    const mapped: Record<string, any> = {};
    for (const [headerName, fieldKey] of Object.entries(mapping)) {
      if (raw[headerName] !== undefined) {
        mapped[fieldKey] = raw[headerName];
      }
    }

    const errors: string[] = [];
    const warnings: string[] = [];
    let isDuplicate = false;
    let duplicateReason: string | undefined;

    // 1. External Order ID
    const externalOrderId = mapped.external_order_id ? String(mapped.external_order_id).trim() : undefined;

    // 2. Customer Name
    const rawName = mapped.customer_name ? String(mapped.customer_name).trim() : '';
    const customerName = rawName;
    if (!customerName || customerName.length < 2) {
      errors.push('اسم العميل مطلوب (حرفين على الأقل)');
    }

    // 3. Primary Phone
    const phoneValidation = formatEgyptianPhone(mapped.customer_phone);
    const customerPhone = phoneValidation.cleanPhone;
    if (!phoneValidation.isValid) {
      errors.push(phoneValidation.error || 'رقم الهاتف الأساسي غير صحيح');
    }

    // 4. Alternative Phone
    let alternativePhone: string | undefined;
    if (mapped.alternative_phone) {
      const altValidation = formatEgyptianPhone(mapped.alternative_phone);
      if (altValidation.isValid) {
        alternativePhone = altValidation.cleanPhone;
      } else {
        warnings.push('رقم الهاتف البديل غير صحيح وتم تجاهله');
      }
    }

    // 5. Governorate
    const governorate = normalizeGovernorate(mapped.governorate);
    if (!mapped.governorate) {
      warnings.push('المحافظة غير محددة، تم تعيينها افتراضياً إلى القاهرة');
    }

    // 6. City / Area
    const cityArea = mapped.city_area ? String(mapped.city_area).trim() : 'مدينة نصر';

    // 7. Customer Address
    const customerAddress = mapped.customer_address ? String(mapped.customer_address).trim() : '';
    if (!customerAddress || customerAddress.length < 3) {
      errors.push('العنوان بالتفصيل مطلوب (3 أحرف على الأقل)');
    }

    // 8. Landmark
    const customerLandmark = mapped.customer_landmark ? String(mapped.customer_landmark).trim() : undefined;

    // 9. COD Amount and Shipping Fee
    let orderValue = 0;
    let shippingFee = 0;
    let codAmount = 0;
    
    const rawCod = mapped.cod_amount !== undefined ? normalizeDigits(mapped.cod_amount).replace(/[^0-9\.]/g, '') : '';
    if (rawCod === '' || isNaN(Number(rawCod))) {
      errors.push('قيمة التحصيل (COD) يجب أن تكون رقماً صالحاً');
    } else {
      orderValue = Number(rawCod);
      if (orderValue < 0) {
        errors.push('قيمة التحصيل لا يمكن أن تكون سالبة');
      }
    }

    if (shippingPricing) {
      if (shippingPricing.pricing_model === 'unified') {
        shippingFee = Number(shippingPricing.default_shipping_fee) || 0;
        if (!shippingFee) {
          errors.push('سعر الشحن الموحد غير مسجل في إعدادات الشركة');
        }
      } else {
        const rate = shippingPricing.governorate_rates[governorate];
        if (rate !== undefined && rate !== null) {
          shippingFee = Number(rate);
        } else {
          errors.push(`لا يوجد سعر شحن مسجل لمحافظة "${governorate}" في إعدادات الشركة`);
        }
      }
    } else {
      errors.push('إعدادات تسعير الشحن للشركة غير موجودة');
    }

    codAmount = orderValue + shippingFee;

    // 10. Delivery Date
    const deliveryDate = normalizeDate(mapped.delivery_date);

    // 12. Delivery Window
    const deliveryFrom = mapped.delivery_from ? String(mapped.delivery_from).trim() : '10:00';
    const deliveryTo = mapped.delivery_to ? String(mapped.delivery_to).trim() : '18:00';

    // 13. Notes
    const notes = mapped.notes ? String(mapped.notes).trim() : undefined;

    // 14. Duplicate Checks
    const phoneAddrKey = `${customerPhone}_${customerAddress.toLowerCase()}`;
    if (externalOrderId && seenInFileExternalIds.has(externalOrderId)) {
      isDuplicate = true;
      duplicateReason = `مكرر داخل نفس الملف بنفس كود الشحنة (${externalOrderId})`;
      warnings.push(duplicateReason);
      totalDuplicates++;
    } else if (customerPhone && customerAddress && seenInFilePhoneAddress.has(phoneAddrKey)) {
      isDuplicate = true;
      duplicateReason = 'مكرر داخل نفس الملف بنفس رقم الهاتف والعنوان';
      warnings.push(duplicateReason);
      totalDuplicates++;
    }

    if (externalOrderId) seenInFileExternalIds.add(externalOrderId);
    if (customerPhone && customerAddress) seenInFilePhoneAddress.add(phoneAddrKey);

    // Check against existing database orders
    if (!isDuplicate && externalOrderId) {
      const dbMatch = existingOrders.find(o => o.external_order_id === externalOrderId);
      if (dbMatch) {
        isDuplicate = true;
        duplicateReason = `كود الشحنة (${externalOrderId}) مسجل مسبقاً في النظام`;
        warnings.push(duplicateReason);
        totalDuplicates++;
      }
    }

    let status: ShipmentImportRowStatus = 'valid';
    if (errors.length > 0) {
      status = 'error';
      totalErrors++;
    } else if (warnings.length > 0 || isDuplicate) {
      status = 'warning';
      totalWarnings++;
      totalValid++;
    } else {
      status = 'valid';
      totalValid++;
    }

    const rowObj: ShipmentImportRow = {
      id: `row-${idx + 1}-${Date.now().toString().slice(-4)}`,
      batch_id: batchId,
      company_id: companyId,
      merchant_id: merchantId,
      row_index: idx + 1,
      external_order_id: externalOrderId,
      customer_name: customerName || 'عميل بدون اسم',
      customer_phone: customerPhone || '01000000000',
      alternative_phone: alternativePhone,
      governorate,
      city_area: cityArea,
      customer_address: customerAddress || 'عنوان غير محدد',
      customer_landmark: customerLandmark,
      cod_amount: codAmount,
      shipping_fee: shippingFee,
      delivery_date: deliveryDate,
      delivery_from: deliveryFrom,
      delivery_to: deliveryTo,
      notes,
      status,
      validation_errors: errors,
      validation_warnings: warnings,
      is_duplicate: isDuplicate,
      duplicate_reason: duplicateReason,
      raw_data: raw,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    processedRows.push(rowObj);
  });

  return {
    rows: processedRows,
    totalValid,
    totalErrors,
    totalWarnings,
    totalDuplicates,
  };
}

/**
 * Generate Excel Template with sample data and Arabic instructions
 */
export function generateExcelTemplate(storeName?: string): Uint8Array {
  const wb = XLSX.utils.book_new();

  // 1. Data Sheet with headers and sample rows
  const headers = STANDARD_IMPORT_FIELDS.map(f => f.labelAr);
  
  const sampleRows = [
    [
      'ORD-101',
      'أحمد محمود السيد',
      '01012345678',
      '01298765432',
      'القاهرة (Cairo)',
      'مدينة نصر',
      'شارع عباس العقاد - عمارة 15 - الدور 3 شقة 6',
      'بجوار كافيه كوستا',
      550,
      new Date().toISOString().split('T')[0],
      'العميل طلب الاتصال قبل الوصول بنصف ساعة',
    ],
    [
      'ORD-102',
      'سارة إبراهيم حسن',
      '01155443322',
      '',
      'الجيزة (Giza)',
      'الدقي',
      'شارع مصدق - برج الأطباء - الدور 7',
      'أمام محطة المترو',
      820,
      new Date(Date.now() + 86400000).toISOString().split('T')[0],
      'معاينة المنتجات مسموحة',
    ],
    [
      'ORD-103',
      'كريم عبد العزيز علي',
      '01288776655',
      '01511223344',
      'الإسكندرية (Alexandria)',
      'سموحة',
      'شارع فوزي معاذ - عمارة الأمل - شقة 12',
      'بجوار نادي سموحة',
      1200,
      new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
      '',
    ],
  ];

  const wsData = [headers, ...sampleRows];
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Set column widths for comfortable reading
  ws['!cols'] = [
    { wch: 18 }, // external_order_id
    { wch: 22 }, // customer_name
    { wch: 16 }, // customer_phone
    { wch: 16 }, // alt phone
    { wch: 20 }, // governorate
    { wch: 16 }, // city_area
    { wch: 45 }, // customer_address
    { wch: 24 }, // landmark
    { wch: 16 }, // cod_amount
    { wch: 16 }, // delivery_date
    { wch: 35 }, // notes
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'الشحنات (Shipments)');

  // 2. Instructions Sheet
  const guideHeaders = ['الحقل (Field)', 'إلزامي؟ (Required)', 'الوصف والتعليمات (Instructions)', 'مثال (Example)'];
  const guideRows = STANDARD_IMPORT_FIELDS.map(f => [
    f.labelAr,
    f.required ? 'نعم (إلزامي)' : 'لا (اختياري)',
    f.description,
    f.example,
  ]);

  const guideWs = XLSX.utils.aoa_to_sheet([
    ['دليل وتعليمات استيراد الشحنات - DELIXA Logistics', '', '', ''],
    [`اسم المتجر: ${storeName || 'المتجر الشريك'}`, '', '', ''],
    ['ملاحظات هامة:', '', '', ''],
    ['1. يرجى كتابة أرقام الهواتف بصيغة مصرية صحيحة (010, 011, 012, 015) مكونة من 11 رقماً.', '', '', ''],
    ['2. قيمة التحصيل (COD) يجب أن تكون أرقاماً صحيحة بدون حروف أو علامات عملة.', '', '', ''],
    ['3. يمكنك إضافة محافظات مصر المعتمدة أو تركها للقاهرة افتراضياً.', '', '', ''],
    [],
    guideHeaders,
    ...guideRows,
  ]);

  guideWs['!cols'] = [
    { wch: 24 },
    { wch: 18 },
    { wch: 50 },
    { wch: 25 },
  ];

  XLSX.utils.book_append_sheet(wb, guideWs, 'دليل الحقول (Guide)');

  // Write binary array
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(wbout);
}

/**
 * Generate CSV template string
 */
export function generateCsvTemplate(): string {
  const headers = STANDARD_IMPORT_FIELDS.map(f => f.labelAr);
  const sampleRow1 = [
    'ORD-101',
    'أحمد محمود السيد',
    '01012345678',
    '01298765432',
    'القاهرة (Cairo)',
    'مدينة نصر',
    'شارع عباس العقاد - عمارة 15',
    'بجوار كافيه كوستا',
    '550',
    '50',
    new Date().toISOString().split('T')[0],
    'العميل طلب الاتصال قبل الوصول',
  ];

  const escapeCsv = (cells: any[]) => cells.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',');
  return '\uFEFF' + [escapeCsv(headers), escapeCsv(sampleRow1)].join('\n');
}

/**
 * Export Batch Error Report as Excel file
 */
export function exportErrorsToExcel(rows: ShipmentImportRow[], batchNumber: string): Uint8Array {
  const errorRows = rows.filter(r => r.status === 'error' || r.validation_errors.length > 0 || r.is_duplicate);
  
  const headers = [
    'رقم السطر',
    'حالة الفحص',
    'أسباب الأخطاء / التنبيهات',
    'رقم الشحنة لدى المتجر',
    'اسم العميل',
    'رقم الهاتف',
    'رقم الهاتف البديل',
    'المحافظة',
    'المنطقة',
    'العنوان بالتفصيل',
    'مبلغ التحصيل (COD)',
    'تاريخ التوصيل',
    'الملاحظات',
  ];

  const dataRows = errorRows.map(r => [
    r.row_index,
    r.status === 'error' ? 'خطأ غير صالح' : 'تنبيه / مكرر',
    [...r.validation_errors, ...r.validation_warnings, r.duplicate_reason].filter(Boolean).join(' | '),
    r.external_order_id || '',
    r.customer_name,
    r.customer_phone,
    r.alternative_phone || '',
    r.governorate,
    r.city_area,
    r.customer_address,
    r.cod_amount,
    r.delivery_date,
    r.notes || '',
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  ws['!cols'] = [
    { wch: 10 },
    { wch: 16 },
    { wch: 45 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 20 },
    { wch: 16 },
    { wch: 40 },
    { wch: 16 },
    { wch: 14 },
    { wch: 30 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, `تقرير أخطاء ${batchNumber}`);
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(wbout);
}

/**
 * Export Entire Batch to Excel
 */
export function exportBatchToExcel(rows: ShipmentImportRow[], batchNumber: string): Uint8Array {
  const headers = [
    'رقم السطر',
    'الحالة',
    'رقم الشحنة المنشأة (DELIXA)',
    'رقم الشحنة لدى المتجر',
    'اسم العميل',
    'رقم الهاتف',
    'رقم الهاتف البديل',
    'المحافظة',
    'المنطقة',
    'العنوان بالتفصيل',
    'أقرب علامة مميزة',
    'مبلغ التحصيل (COD)',
    'تاريخ التوصيل',
    'الملاحظات',
    'أسباب وملاحظات الفحص',
  ];

  const statusLabels: Record<string, string> = {
    valid: 'صالح ومؤهل',
    warning: 'تحذير / مكرر',
    error: 'خطأ يتطلب تصحيح',
    imported: 'تم الاستيراد بنجاح',
    skipped: 'تم تخطيه',
  };

  const dataRows = rows.map(r => [
    r.row_index,
    statusLabels[r.status] || r.status,
    r.created_order_number || '',
    r.external_order_id || '',
    r.customer_name,
    r.customer_phone,
    r.alternative_phone || '',
    r.governorate,
    r.city_area,
    r.customer_address,
    r.customer_landmark || '',
    r.cod_amount,
    r.delivery_date,
    r.notes || '',
    [...r.validation_errors, ...r.validation_warnings, r.duplicate_reason].filter(Boolean).join(' | '),
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  ws['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 24 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 20 },
    { wch: 16 },
    { wch: 40 },
    { wch: 20 },
    { wch: 16 },
    { wch: 14 },
    { wch: 30 },
    { wch: 40 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, `شحنات الدفعة ${batchNumber}`);
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(wbout);
}
