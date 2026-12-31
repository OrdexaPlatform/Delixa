import { createClient } from '@supabase/supabase-js';
import { returnsTotalValue, returnsDebitTotal, ledgerWithRunningBalance, merchantLedgerPosition, merchantPosition, settlementEffect } from './money.mjs';
import { orderStatusLabelAr } from './labels.mjs';
import { supabase, isSupabaseConfigured, supabaseUrl, supabaseAnonKey } from './supabase';
import { 
  Company, 
  Profile, 
  Courier, 
  Merchant, 
  Order, 
  OrderEvent, 
  ReturnRecord, 
  AppNotification, 
  CourierSettlement, 
  CourierCollectionSummary,
  MerchantTransaction,
  MerchantSettlement,
  MerchantFinancialSummary,
  DeliverySlot,
  ShippingPricingSettings,
  PricingModel,
  OrderStatus,
  CustomerResponseStatus,
  ReturnStatus,
  ReturnReason,
  DeliveryFailureReason,
  SessionMode
} from '../types';
import { hashPassword, verifyPassword, normalizeEmployeeId } from './crypto';
import { demoDb, DEMO_COMPANY_ID } from './demoDb';
import { safeFetchJson } from '../utils/apiClient';
import { getErrorMessage } from '../utils/errorHandler';

// Session Mode Control for clean data separation
let currentSessionMode: SessionMode = 'production';

export function setDatabaseSessionMode(mode: SessionMode) {
  currentSessionMode = mode;
}

export function getDatabaseSessionMode(): SessionMode {
  return currentSessionMode;
}

export function isDemoScope(companyId?: string | null): boolean {
  if (currentSessionMode === 'demo') return true;
  if (companyId && (companyId === DEMO_COMPANY_ID || companyId.startsWith('demo-'))) return true;
  return false;
}

export function isCompanySubscriptionActive(company?: Partial<Company> | null): {
  isValid: boolean;
  isExpired: boolean;
  isSuspended: boolean;
  isTrial: boolean;
  daysRemaining: number;
  message?: string;
} {
  if (!company) {
    return { isValid: true, isExpired: false, isSuspended: false, isTrial: false, daysRemaining: 999 };
  }

  if (company.status === 'suspended' || company.status === 'disabled') {
    return {
      isValid: false,
      isExpired: false,
      isSuspended: true,
      isTrial: Boolean((company as any).is_trial),
      daysRemaining: 0,
      message: 'حساب شركتك موقوف حالياً. يرجى التواصل مع إدارة DELIXA.',
    };
  }

  if (company.subscription_end_date) {
    const endDate = new Date(company.subscription_end_date);
    const now = new Date();
    endDate.setHours(23, 59, 59, 999);
    const diffMs = endDate.getTime() - now.getTime();
    const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffMs < 0 || company.status === 'expired') {
      return {
        isValid: false,
        isExpired: true,
        isSuspended: false,
        isTrial: Boolean((company as any).is_trial),
        daysRemaining: 0,
        message: 'انتهت فترة الاشتراك أو التجربة المجانية. حسابك في وضع القراءة فقط. يرجى تجديد الاشتراك للمتابعة.',
      };
    }

    return {
      isValid: true,
      isExpired: false,
      isSuspended: false,
      isTrial: Boolean((company as any).is_trial),
      daysRemaining: Math.max(0, daysRemaining),
    };
  }

  return {
    isValid: true,
    isExpired: false,
    isSuspended: false,
    isTrial: false,
    daysRemaining: 999,
  };
}

export { DEMO_COMPANY_ID, demoDb };

export interface FailureReasonItem {
  id: DeliveryFailureReason;
  label: string;
  enLabel: string;
}

export const FAILURE_REASONS: FailureReasonItem[] = [
  { id: 'customer_unavailable', label: 'العميل غير متاح / لم يتم الرد', enLabel: 'Customer unavailable / No answer' },
  { id: 'customer_no_answer', label: 'العميل لا يرد على الهاتف', enLabel: 'Customer no answer' },
  { id: 'wrong_phone', label: 'رقم الهاتف غير صحيح أو مغلق', enLabel: 'Wrong or closed phone' },
  { id: 'wrong_address', label: 'العنوان غير واضح / خاطئ', enLabel: 'Wrong or unclear address' },
  { id: 'customer_refused', label: 'رفض العميل استلام الشحنة', enLabel: 'Customer refused delivery' },
  { id: 'customer_requested_reschedule', label: 'طلب العميل تأجيل الاستلام', enLabel: 'Customer requested reschedule' },
  { id: 'other', label: 'سبب آخر', enLabel: 'Other reason' }
];

export const FAILURE_REASONS_MAP: Record<string, string> = {
  customer_unavailable: 'العميل غير متاح / لم يتم الرد',
  customer_no_answer: 'العميل لا يرد على الهاتف',
  wrong_phone: 'رقم الهاتف غير صحيح أو مغلق',
  wrong_address: 'العنوان غير واضح / خاطئ',
  customer_refused: 'رفض العميل استلام الشحنة',
  customer_requested_reschedule: 'طلب العميل تأجيل الاستلام',
  other: 'سبب آخر',
};

export function getFailureReasonLabel(reasonId?: string, isRtl: boolean = true): string {
  if (!reasonId) return '';
  const item = FAILURE_REASONS.find(r => r.id === reasonId);
  if (item) return isRtl ? item.label : item.enLabel;
  return FAILURE_REASONS_MAP[reasonId] || reasonId;
}

export interface ReturnReasonItem {
  id: ReturnReason;
  label: string;
  enLabel: string;
}

export const RETURN_REASONS: ReturnReasonItem[] = [
  { id: 'customer_refused', label: 'رفض العميل الاستلام (عدم الرغبة)', enLabel: 'Customer refused (No desire)' },
  { id: 'damaged_shipment', label: 'تلف أو عيب في المنتج', enLabel: 'Damaged or defective item' },
  { id: 'wrong_address', label: 'تعذر الوصول / خطأ في العنوان', enLabel: 'Address unreachable / wrong' },
  { id: 'customer_unavailable', label: 'العميل غير متواجد ومغلق', enLabel: 'Customer unavailable / phone closed' },
  { id: 'customer_cancellation', label: 'إلغاء الطلب من قبل العميل', enLabel: 'Customer cancellation' },
  { id: 'merchant_request', label: 'طلب استرجاع من التاجر', enLabel: 'Merchant recall request' },
  { id: 'other', label: 'أسباب أخرى', enLabel: 'Other reason' }
];

export const RETURN_REASONS_MAP: Record<string, string> = {
  customer_refused: 'رفض العميل الاستلام (عدم الرغبة)',
  damaged_shipment: 'تلف أو عيب في المنتج',
  wrong_address: 'تعذر الوصول / خطأ في العنوان',
  customer_unavailable: 'العميل غير متواجد ومغلق',
  customer_cancellation: 'إلغاء الطلب من قبل العميل',
  merchant_request: 'طلب استرجاع من التاجر',
  other: 'أسباب أخرى',
};

export function getReturnReasonLabel(reasonId?: string, isRtl: boolean = true): string {
  if (!reasonId) return '';
  const item = RETURN_REASONS.find(r => r.id === reasonId);
  if (item) return isRtl ? item.label : item.enLabel;
  return RETURN_REASONS_MAP[reasonId] || reasonId;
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
  'الوادي الجديد (New Valley)'
];

export const DEFAULT_GOVERNORATE_RATES: Record<string, number> = {
  'القاهرة (Cairo)': 45,
  'الجيزة (Giza)': 45,
  'القليوبية (Qalyubia)': 50,
  'الإسكندرية (Alexandria)': 60,
  'الشرقية (Sharqia)': 60,
  'الدقهلية (Dakahlia)': 60,
  'الغربية (Gharbia)': 60,
  'المنوفية (Monufia)': 60,
  'البحيرة (Beheira)': 65,
  'دمياط (Damietta)': 65,
  'بورسعيد (Port Said)': 65,
  'الإسماعيلية (Ismailia)': 65,
  'السويس (Suez)': 65,
  'كفر الشيخ (Kafr El Sheikh)': 65,
  'الفيوم (Fayoum)': 65,
  'بني سويف (Beni Suef)': 70,
  'المنيا (Minya)': 75,
  'أسيوط (Asyut)': 80,
  'سوهاج (Sohag)': 85,
  'قنا (Qena)': 90,
  'الأقصر (Luxor)': 95,
  'أسوان (Aswan)': 100,
  'البحر الأحمر (Red Sea)': 110,
  'مطروح (Matrouh)': 110,
  'شمال سيناء (North Sinai)': 120,
  'جنوب سيناء (South Sinai)': 120,
  'الوادي الجديد (New Valley)': 120,
};

export const DEFAULT_SHIPPING_PRICING: ShippingPricingSettings = {
  pricing_model: 'unified',
  default_shipping_fee: 50,
  governorate_rates: DEFAULT_GOVERNORATE_RATES,
};

export function calculateShippingFee(pricing?: ShippingPricingSettings | null, governorate?: string): number {
  const p = pricing || DEFAULT_SHIPPING_PRICING;
  if (p.pricing_model === 'unified') {
    return Number(p.default_shipping_fee) || 50;
  }
  if (!governorate) {
    return Number(p.default_shipping_fee) || 50;
  }
  const direct = p.governorate_rates[governorate];
  if (direct !== undefined) return Number(direct);

  const matched = Object.keys(p.governorate_rates).find(k => 
    k.includes(governorate) || governorate.includes(k) ||
    governorate.split(' ')[0] === k.split(' ')[0]
  );
  if (matched && p.governorate_rates[matched] !== undefined) {
    return Number(p.governorate_rates[matched]);
  }
  return Number(p.default_shipping_fee) || 50;
}

export const DEFAULT_DELIVERY_SLOTS: DeliverySlot[] = [
  { id: 'slot-1', name: 'الفترة الصباحية (Morning)', from_time: '10:00', to_time: '14:00', is_active: true },
  { id: 'slot-2', name: 'الفترة المسائية (Evening)', from_time: '17:00', to_time: '21:00', is_active: true },
];

export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function generateToken(length: number = 24): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// REALTIME SUBSCRIPTIONS
import { orderDeltaQuery, hasFreshRows, deltaFallbackMs } from './liveSync.mjs';

const BROADCAST_EVENT = 'delixa-realtime-order-sync';
const SUPABASE_REST_BASE = `${String(supabaseUrl || '').replace(/\/+$/, '')}/rest/v1`;
const SUPABASE_ANON_KEY = String(supabaseAnonKey || '');
let liveChannelSeq = 0;

export function notifyOrderUpdated(orderId?: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BROADCAST_EVENT, { detail: { orderId } }));
  }
}

export function subscribeOrderUpdates(
  callback: (orderId?: string) => void,
  options?: { companyId?: string; intervalMs?: number }
): () => void {
  const handleCustomEvent = (e: any) => {
    callback(e.detail?.orderId);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(BROADCAST_EVENT, handleCustomEvent);
  }

  // Supabase Realtime Channel.
  // Every subscriber gets its own topic: a shared name made supabase-js hand
  // back the same channel to several components, and the first component that
  // unmounted removed the channel for everybody (the page then stopped
  // updating until a manual refresh).
  let channel: any = null;
  if (isSupabaseConfigured) {
    try {
      channel = supabase
        .channel(`delixa-live-sync-${++liveChannelSeq}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
          callback((payload.new as any)?.id || (payload.old as any)?.id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => {
          callback();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_events' }, (payload) => {
          callback((payload.new as any)?.order_id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'returns' }, (payload) => {
          callback((payload.new as any)?.order_id);
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime channel subscription notice:', e);
    }
  }

  // Delta fallback: Realtime only delivers rows for tables that are in the
  // supabase_realtime publication. Until that is enabled (or when the socket
  // drops) poll only what changed since the last sync — a few rows, not the
  // whole list — so the screen still updates on its own.
  let sinceIso = new Date().toISOString();
  let timer: any = null;
  if (isSupabaseConfigured && options?.companyId) {
    const interval = deltaFallbackMs(options.intervalMs);
    timer = setInterval(async () => {
      try {
        const query = orderDeltaQuery(options.companyId!, sinceIso);
        if (!query) return;
        const res = await fetch(`${SUPABASE_REST_BASE}/${query}`, {
          headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
        });
        if (!res.ok) return;
        const rows = await res.json();
        if (hasFreshRows(rows, sinceIso)) {
          sinceIso = new Date().toISOString();
          callback(rows[0]?.id);
        }
      } catch {
        /* silent: the next tick retries */
      }
    }, interval);
  }

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(BROADCAST_EVENT, handleCustomEvent);
    }
    if (timer) clearInterval(timer);
    if (channel && isSupabaseConfigured) {
      supabase.removeChannel(channel);
    }
  };
}

// Format merchant rows from database
function formatMerchantRow(m: any): Merchant {
  if (!m) return m;
  return {
    ...m,
    brand_name: m.brand_name || undefined,
    whatsapp: m.whatsapp || undefined,
    email: m.email || undefined,
    logo_url: m.logo_url || undefined,
    notes: m.notes || undefined,
  } as Merchant;
}

// DATABASE LAYER IMPLEMENTATION (SUPABASE PRODUCTION)
const supabaseDb = {
  // ==========================================
  // COMPANIES
  // ==========================================
  async getCompanies(): Promise<Company[]> {
    const { data, error } = await supabase.from('companies').select('*');
    if (error) {
      console.error('Error fetching companies:', error);
      return [];
    }
    return (data || []) as Company[];
  },

  async getCompanyById(id: string): Promise<Company | null> {
    if (!id) return null;
    const { data, error } = await supabase.from('companies').select('*').eq('id', id).single();
    if (error) return null;
    return data as Company;
  },

  async createCompany(data: { name: string; phone: string; email: string; address: string; logo_url?: string; plan_code?: string }): Promise<Company> {
    const trialEndDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const newCompany = {
      name: data.name.trim(),
      phone: data.phone.trim(),
      email: data.email.trim().toLowerCase(),
      address: data.address.trim(),
      logo_url: data.logo_url || '',
      status: 'active',
      is_trial: true,
      plan_code: data.plan_code || 'trial',
      plan_name: 'فترة تجريبية (١٥ يوم)',
      subscription_start_date: new Date().toISOString().split('T')[0],
      subscription_end_date: trialEndDate,
      delivery_slots: DEFAULT_DELIVERY_SLOTS,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: created, error } = await supabase.from('companies').insert([newCompany]).select().single();
    if (error) throw new Error(error.message || 'فشل إنشاء سجل الشركة في Supabase');

    try {
      await supabase.from('platform_subscriptions').insert([{
        company_id: created.id,
        plan_code: 'trial',
        plan_name: 'فترة تجريبية (١٥ يوم)',
        price: 0,
        currency: 'EGP',
        billing_cycle: 'trial',
        start_date: new Date().toISOString().split('T')[0],
        end_date: trialEndDate.split('T')[0],
        status: 'trial',
        payment_status: 'paid',
        auto_renewal: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }]);
    } catch (subErr) {
      console.warn('Initial trial subscription record notice:', subErr);
    }

    return created as Company;
  },

  async updateCompany(id: string, updates: Partial<Company>): Promise<Company | null> {
    const { data, error } = await supabase
      .from('companies')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) return null;
    notifyOrderUpdated();
    return data as Company;
  },

  async updateCompanyProfile(companyId: string, data: { name?: string; phone?: string; email?: string; address?: string; logo_url?: string }): Promise<Company> {
    const { data: updated, error } = await supabase
      .from('companies')
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq('id', companyId)
      .select()
      .single();
    if (error || !updated) throw new Error(error?.message || 'فشل تحديث بيانات الشركة');
    notifyOrderUpdated();
    return updated as Company;
  },

  // ==========================================
  // PROFILES
  // ==========================================
  async getProfiles(companyId?: string): Promise<Profile[]> {
    let query = supabase.from('profiles').select('*');
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    const { data, error } = await query;
    if (error) {
      console.error('Error fetching profiles:', error);
      return [];
    }
    return (data || []) as Profile[];
  },

  async getProfileById(id: string): Promise<Profile | null> {
    if (!id) return null;
    const { data, error } = await supabase.from('profiles').select('*').eq('id', id).single();
    if (error) return null;
    return data as Profile;
  },

  async getProfileByAuthUserId(authUserId: string): Promise<Profile | null> {
    if (!authUserId) return null;
    // .single() throws when an account somehow has more than one profile row
    // (e.g. a provisioning trigger plus a manual insert). Pick the owner/admin
    // row instead of returning null and locking the account out.
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('auth_user_id', authUserId)
      .order('created_at', { ascending: true })
      .limit(10);
    if (error || !data || data.length === 0) return null;
    const owner = data.find((p: any) => p.is_owner === true);
    const admin = data.find((p: any) => p.role === 'admin');
    return (owner || admin || data[0]) as Profile;
  },

  async createProfile(data: { auth_user_id: string; company_id: string; full_name: string; phone: string; role: 'admin' | 'courier' }): Promise<Profile> {
    if (!data.auth_user_id) {
      throw new Error('معرف المستخدم auth_user_id مطلوب لإنشاء الملف الشخصي');
    }

    const newProfile = {
      auth_user_id: data.auth_user_id,
      company_id: data.company_id,
      full_name: data.full_name.trim(),
      phone: data.phone.trim(),
      role: data.role,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: created, error } = await supabase.from('profiles').insert([newProfile]).select().single();
    if (error) throw new Error(error.message || 'فشل إنشاء الملف الشخصي');
    return created as Profile;
  },

  async updateProfile(id: string, updates: Partial<Profile>): Promise<Profile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) return null;
    notifyOrderUpdated();
    return data as Profile;
  },

  async updateAdminProfile(companyId: string, profileId: string, data: { full_name?: string; phone?: string }): Promise<Profile> {
    const { data: updated, error } = await supabase
      .from('profiles')
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq('id', profileId)
      .eq('company_id', companyId)
      .select()
      .single();
    if (error || !updated) throw new Error(error?.message || 'فشل تحديث بيانات المدير');
    notifyOrderUpdated();
    return updated as Profile;
  },

  // ==========================================
  // COURIERS
  // ==========================================
  async getCouriers(companyId: string): Promise<Courier[]> {
    if (!companyId) return [];
    const { data, error } = await supabase.from('couriers').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    if (error) {
      console.error('Error fetching couriers:', error);
      return [];
    }
    return (data || []) as Courier[];
  },

  async getCourierById(companyId: string, id: string): Promise<Courier | null> {
    if (!id) return null;
    let query = supabase.from('couriers').select('*').eq('id', id);
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    const { data, error } = await query.single();
    if (error) return null;
    return data as Courier;
  },

  /**
   * Employee codes are unique per company, not platform-wide, so the same code
   * can exist in several companies. Return every match; callers must scope by
   * company (or ask the user which company) instead of picking one at random.
   */
  async getCouriersByEmployeeId(employeeId: string, companyId?: string): Promise<Courier[]> {
    if (!employeeId) return [];
    const cleanId = normalizeEmployeeId(employeeId);
    let query = supabase.from('couriers').select('*').ilike('employee_id', cleanId);
    if (companyId) query = query.eq('company_id', companyId);
    const { data, error } = await query;
    if (!error && data && data.length > 0) return data as Courier[];

    let exact = supabase.from('couriers').select('*').eq('employee_id', employeeId.trim());
    if (companyId) exact = exact.eq('company_id', companyId);
    const { data: exactData } = await exact;
    return (exactData || []) as Courier[];
  },

  async getCourierByEmployeeId(employeeId: string): Promise<Courier | null> {
    if (!employeeId) return null;
    const cleanId = normalizeEmployeeId(employeeId);
    const { data, error } = await supabase.from('couriers').select('*').ilike('employee_id', cleanId).single();
    if (error || !data) {
      // Try exact or without dashes
      const { data: fallback } = await supabase.from('couriers').select('*').eq('employee_id', employeeId.trim()).single();
      return (fallback || null) as Courier | null;
    }
    return data as Courier;
  },

  verifyCourierPassword(courier: Courier, enteredPassword?: string): boolean {
    if (!enteredPassword || !courier) return false;
    const storedHash = (courier as any).password_hash || courier.password || '';
    return verifyPassword(enteredPassword, storedHash, courier.employee_id);
  },

  async createCourier(companyId: string, data: { employee_id: string; full_name: string; phone: string; area: string; password?: string; status?: 'active' | 'inactive' }): Promise<Courier> {
    if (!companyId) throw new Error('معرف الشركة مطلوب');
    
    // Check existing employee ID
    const cleanEmpId = normalizeEmployeeId(data.employee_id);
    const { data: existing } = await supabase
      .from('couriers')
      .select('id')
      .eq('company_id', companyId)
      .ilike('employee_id', cleanEmpId)
      .maybeSingle();
      
    if (existing) {
      throw new Error(`كود المندوب (${data.employee_id}) مسجل مسبقاً في هذه الشركة`);
    }

    const courierPassword = data.password ? data.password.trim() : '123456';
    const pwdHash = hashPassword(courierPassword);

    // Option 1: Try creating via secure server-side endpoint if available
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (token && typeof window !== 'undefined') {
        const { ok, data: json, error: fetchErr } = await safeFetchJson<any>('/api/admin/create-courier', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({
            employee_id: cleanEmpId,
            full_name: data.full_name.trim(),
            phone: data.phone.trim(),
            area: data.area.trim(),
            password: courierPassword,
            password_hash: pwdHash,
            status: data.status || 'active',
          }),
        });

        if (ok && json?.success && json.courier) {
          notifyOrderUpdated();
          return json.courier as Courier;
        } else if (json?.error) {
          throw new Error(getErrorMessage(json.error, 'فشل إنشاء حساب المندوب'));
        } else if (fetchErr && !fetchErr.includes('404')) {
          throw new Error(getErrorMessage(fetchErr, 'فشل إنشاء حساب المندوب'));
        }
      }
    } catch (serverErr: any) {
      if (serverErr.message && !serverErr.message.includes('fetch') && !serverErr.message.includes('404')) {
        throw serverErr;
      }
      console.warn('Backend create-courier endpoint notice (using direct Supabase Auth client):', serverErr);
    }

    // Option 2: Direct Supabase Auth user registration with isolated client
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('إعدادات Supabase غير متوفرة لإنشاء حساب المندوب');
    }

    const unpersistedAuthClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const cleanCompanyFragment = companyId.replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase();
    const cleanEmpFragment = cleanEmpId.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const courierEmail = `${cleanEmpFragment}.${cleanCompanyFragment}@courier.delixa.app`;

    const { data: authData, error: authError } = await unpersistedAuthClient.auth.signUp({
      email: courierEmail,
      password: courierPassword,
      options: {
        data: {
          role: 'courier',
          company_id: companyId,
          employee_id: cleanEmpId,
          full_name: data.full_name.trim(),
          phone: data.phone.trim(),
        },
      },
    });

    if (authError && !authData?.user) {
      // If user already exists in auth
      if (!authError.message?.includes('already registered')) {
        throw new Error(getErrorMessage(authError.message, 'فشل إنشاء حساب المصادقة للمندوب في Supabase Auth'));
      }
    }

    const authUserId = authData?.user?.id;
    if (!authUserId) {
      throw new Error('تعذر الحصول على معرف المستخدم الحقيقي من Supabase Auth');
    }

    // 2. Fetch or create Profile with real auth_user_id
    let profile = await this.getProfileByAuthUserId(authUserId);
    if (!profile) {
      profile = await this.createProfile({
        auth_user_id: authUserId,
        company_id: companyId,
        full_name: data.full_name.trim(),
        phone: data.phone.trim(),
        role: 'courier',
      });
    }

    // 3. Create Courier record linking to profile_id and company_id
    const newCourier = {
      company_id: companyId,
      profile_id: profile.id,
      employee_id: cleanEmpId,
      full_name: data.full_name.trim(),
      phone: data.phone.trim(),
      area: data.area.trim(),
      password_hash: pwdHash,
      status: data.status || 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: created, error } = await supabase.from('couriers').insert([newCourier]).select().single();
    if (error) {
      throw new Error(getErrorMessage(error.message, 'فشل حفظ المندوب في قاعدة البيانات'));
    }
    notifyOrderUpdated();
    return created as Courier;
  },

  async updateCourier(companyId: string, id: string, data: Partial<Courier> & { password?: string }): Promise<Courier | null> {
    const updates: any = {
      ...data,
      updated_at: new Date().toISOString(),
    };
    if (data.employee_id) {
      updates.employee_id = normalizeEmployeeId(data.employee_id);
    }
    if (data.password) {
      updates.password_hash = hashPassword(data.password);
      delete updates.password;
    }

    const { data: updated, error } = await supabase
      .from('couriers')
      .update(updates)
      .eq('id', id)
      .eq('company_id', companyId)
      .select()
      .single();

    if (error) return null;
    notifyOrderUpdated();
    return updated as Courier;
  },

  async deleteCourier(companyId: string, id: string): Promise<boolean> {
    const { error } = await supabase.from('couriers').delete().eq('id', id).eq('company_id', companyId);
    if (error) return false;
    notifyOrderUpdated();
    return true;
  },

  async updateCourierSelfProfile(companyId: string, courierId: string, data: { full_name?: string; phone?: string; vehicle_type?: string; vehicle_plate?: string }): Promise<Courier> {
    const courier = await this.getCourierById(companyId, courierId);
    if (!courier) throw new Error('حساب المندوب غير موجود');

    const { data: updated, error } = await supabase
      .from('couriers')
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq('id', courierId)
      .eq('company_id', companyId)
      .select()
      .single();

    if (error || !updated) throw new Error('فشل تحديث بيانات المندوب');
    notifyOrderUpdated();
    return updated as Courier;
  },

  // ==========================================
  // MERCHANTS
  // ==========================================
  async getMerchants(companyId: string): Promise<Merchant[]> {
    if (!companyId) return [];
    const { data, error } = await supabase
      .from('merchants')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching merchants:', error);
      return [];
    }
    return (data || []).map(formatMerchantRow);
  },

  async getMerchantById(companyId: string, id: string): Promise<Merchant | null> {
    if (!id) return null;
    const { data, error } = await supabase
      .from('merchants')
      .select('*')
      .eq('id', id)
      .eq('company_id', companyId)
      .single();

    if (error || !data) return null;
    return formatMerchantRow(data);
  },

  async createMerchant(companyId: string, data: { store_name: string; owner_name: string; brand_name?: string; phone: string; whatsapp?: string; email?: string; address: string; logo_url?: string; notes?: string; status?: 'active' | 'inactive' }): Promise<Merchant> {
    if (!companyId) throw new Error('معرف الشركة مطلوب');

    const payload = {
      company_id: companyId,
      store_name: data.store_name.trim(),
      owner_name: data.owner_name.trim(),
      brand_name: typeof data.brand_name === 'string' && data.brand_name.trim() ? data.brand_name.trim() : null,
      phone: data.phone.trim(),
      whatsapp: typeof data.whatsapp === 'string' && data.whatsapp.trim() ? data.whatsapp.trim() : null,
      email: typeof data.email === 'string' && data.email.trim() ? data.email.trim() : null,
      address: data.address.trim(),
      logo_url: typeof data.logo_url === 'string' && data.logo_url.trim() ? data.logo_url.trim() : null,
      notes: typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim() : null,
      status: data.status === 'inactive' ? 'inactive' : 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    
    // First, try server-side creation route if token exists
    const sessionStr = typeof window !== 'undefined' ? localStorage.getItem('delixa_auth_session') : null;
    let token = '';
    try {
      if (sessionStr) {
        const parsed = JSON.parse(sessionStr);
        token = parsed?.token || '';
      }
    } catch (_) {}

    // Check supabase active session token as well
    if (!token && isSupabaseConfigured) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session?.access_token) {
          token = sessionData.session.access_token;
        }
      } catch (_) {}
    }

    if (token) {
      try {
        const { ok, data: apiJson, error: apiErr } = await safeFetchJson<any>('/api/admin/create-merchant', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        if (ok && apiJson?.success && apiJson.merchant) {
          notifyOrderUpdated();
          return formatMerchantRow(apiJson.merchant);
        } else if (apiJson?.error) {
          throw new Error(apiJson.error);
        }
      } catch (e: any) {
        if (e.message && !e.message.includes('fetch')) {
          throw e;
        }
        console.warn('Server API create-merchant attempt passed to client supabase directly:', e);
      }
    }

    // Direct Supabase Client Creation
    const { data: created, error } = await supabase
      .from('merchants')
      .insert([payload])
      .select()
      .single();

    if (error) {
      console.error('Error creating merchant in Supabase:', error);
      throw new Error(error.message || 'فشل حفظ بيانات التاجر في قاعدة البيانات');
    }

    notifyOrderUpdated();
    return formatMerchantRow(created);
  },

  async updateMerchant(companyId: string, id: string, data: Partial<Merchant>): Promise<Merchant | null> {
    if (!companyId || !id) return null;

    const raw = data || {};
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (raw.store_name !== undefined) updates.store_name = raw.store_name.trim();
    if (raw.owner_name !== undefined) updates.owner_name = raw.owner_name.trim();
    if (raw.brand_name !== undefined) updates.brand_name = typeof raw.brand_name === 'string' && raw.brand_name.trim() ? raw.brand_name.trim() : null;
    if (raw.phone !== undefined) updates.phone = raw.phone.trim();
    if (raw.whatsapp !== undefined) updates.whatsapp = typeof raw.whatsapp === 'string' && raw.whatsapp.trim() ? raw.whatsapp.trim() : null;
    if (raw.email !== undefined) updates.email = typeof raw.email === 'string' && raw.email.trim() ? raw.email.trim() : null;
    if (raw.address !== undefined) updates.address = raw.address.trim();
    if (raw.logo_url !== undefined) updates.logo_url = typeof raw.logo_url === 'string' && raw.logo_url.trim() ? raw.logo_url.trim() : null;
    if (raw.notes !== undefined) updates.notes = typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : null;
    if (raw.status !== undefined) updates.status = raw.status === 'inactive' ? 'inactive' : 'active';

    // First try server API if token is present
    const sessionStr = typeof window !== 'undefined' ? localStorage.getItem('delixa_auth_session') : null;
    let token = '';
    try {
      if (sessionStr) {
        const parsed = JSON.parse(sessionStr);
        token = parsed?.token || '';
      }
    } catch (_) {}

    if (!token && isSupabaseConfigured) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session?.access_token) {
          token = sessionData.session.access_token;
        }
      } catch (_) {}
    }

    if (token) {
      try {
        const { ok, data: apiJson } = await safeFetchJson<any>(`/api/admin/update-merchant/${id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify(updates),
        });
        if (ok && apiJson?.success && apiJson.merchant) {
          notifyOrderUpdated();
          return formatMerchantRow(apiJson.merchant);
        } else if (apiJson?.error) {
          throw new Error(apiJson.error);
        }
      } catch (e: any) {
        if (e.message && !e.message.includes('fetch')) {
          throw e;
        }
        console.warn('Server API update-merchant attempt passed to client supabase directly:', e);
      }
    }

    const { data: updated, error } = await supabase
      .from('merchants')
      .update(updates)
      .eq('id', id)
      .eq('company_id', companyId)
      .select()
      .single();

    if (error) {
      console.error('Error updating merchant in Supabase:', error);
      throw new Error(error.message || 'فشل تحديث بيانات التاجر في قاعدة البيانات');
    }

    notifyOrderUpdated();
    return formatMerchantRow(updated);
  },

  async deleteMerchant(companyId: string, id: string): Promise<boolean> {
    const { error } = await supabase.from('merchants').delete().eq('id', id).eq('company_id', companyId);
    if (error) return false;
    notifyOrderUpdated();
    return true;
  },

  // ==========================================
  // ORDERS
  // ==========================================
  async getNextOrderNumber(companyId: string): Promise<string> {
    const prefix = 'ORD';
    const rand = Math.floor(100 + Math.random() * 900);
    const timestamp = Date.now().toString().slice(-6);
    return `${prefix}-${timestamp}-${rand}`;
  },

  async getOrders(companyId: string, courierId?: string | null, merchantId?: string | null): Promise<Order[]> {
    if (!companyId) return [];
    let query = supabase.from('orders').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    if (courierId) {
      query = query.eq('courier_id', courierId);
    }
    if (merchantId) {
      query = query.eq('merchant_id', merchantId);
    }
    const { data, error } = await query;
    if (error) {
      console.error('Error fetching orders:', error);
      return [];
    }
    return (data || []) as Order[];
  },

  async getOrderById(companyId: string, id: string): Promise<Order | null> {
    if (!id) return null;
    let query = supabase.from('orders').select('*').eq('id', id);
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    const { data, error } = await query.single();
    if (error) return null;
    return data as Order;
  },

  /**
   * Public tracking lookup. Goes through the SECURITY DEFINER RPC that returns
   * only the sanitized fields of the one shipment behind this token, so the
   * orders table never has to be readable by an anonymous browser.
   */
  async getOrderByToken(token: string): Promise<{ order: Order; merchant?: Merchant | null; company?: Company | null } | null> {
    if (!token || !token.trim()) return null;
    const cleanToken = token.trim();
    const { data, error } = await supabase.rpc('get_public_shipment_by_token', { p_token: cleanToken });
    if (error || !data) return null;
    const payload: any = data;
    if (!payload?.success || !payload?.shipment) return null;
    const s = payload.shipment;

    const order = {
      id: s.id || cleanToken,
      confirmation_token: s.token,
      order_number: s.order_number,
      status: s.status,
      customer_name: s.customer_name,
      customer_phone: s.customer_phone,
      customer_address: s.customer_address,
      city_area: s.city_area,
      governorate: s.governorate,
      customer_landmark: s.customer_landmark,
      cod_amount: s.cod_amount,
      delivery_date: s.delivery_date,
      delivery_from: s.delivery_from,
      delivery_to: s.delivery_to,
      customer_response_status: s.customer_response_status,
      customer_responded_at: s.customer_responded_at,
      customer_selected_date: s.customer_selected_date,
      customer_selected_from: s.customer_selected_from,
      customer_selected_to: s.customer_selected_to,
      customer_note: s.customer_note,
      customer_cancellation_reason: s.customer_cancellation_reason,
      created_at: s.created_at,
      link_opened_at: s.link_opened_at,
      last_link_opened_at: s.last_link_opened_at,
      link_open_count: s.link_open_count,
    } as unknown as Order;

    return {
      order,
      merchant: (s.merchant || null) as Merchant | null,
      company: (s.company || null) as Company | null,
    };
  },

  async createOrder(companyId: string, data: {
    merchant_id: string;
    courier_id?: string | null;
    order_number?: string;
    customer_name: string;
    customer_phone: string;
    governorate?: string;
    city_area?: string;
    customer_address: string;
    customer_landmark?: string;
    cod_amount: number;
    shipping_fee?: number;
    delivery_date: string;
    delivery_from: string;
    delivery_to: string;
    notes?: string;
    status?: OrderStatus;
  }): Promise<Order> {
    if (!companyId) throw new Error('معرف الشركة مطلوب لإنشاء الشحنة');

    // Try server-side secure create-order route first
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (token && typeof window !== 'undefined') {
        const { ok, data: json } = await safeFetchJson<any>('/api/admin/create-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify(data),
        });

        if (ok && json?.success && json.order) {
          notifyOrderUpdated();
          return json.order as Order;
        } else if (json?.error) {
          throw new Error(json.error);
        }
      }
    } catch (e: any) {
      if (e.message && !e.message.includes('fetch')) {
        throw e;
      }
      console.warn('Backend create-order endpoint attempt passed to Supabase client:', e);
    }

    // 1. Verify merchant belongs to company
    const merchant = await this.getMerchantById(companyId, data.merchant_id);
    if (!merchant) throw new Error('التاجر المحدد غير تابع لهذه الشركة أو غير موجود');

    // 2. Verify courier belongs to company if assigned
    if (data.courier_id) {
      const courier = await this.getCourierById(companyId, data.courier_id);
      if (!courier) throw new Error('المندوب المحدد غير تابع لهذه الشركة');
    }

    const orderNumber = data.order_number?.trim() || await this.getNextOrderNumber(companyId);
    const token = generateToken(32);
    const initialStatus = data.status || (data.courier_id ? 'assigned' : 'pending');

    const newOrder: Record<string, any> = {
      company_id: companyId,
      merchant_id: data.merchant_id,
      courier_id: data.courier_id || null,
      order_number: orderNumber,
      customer_name: data.customer_name.trim(),
      customer_phone: data.customer_phone.trim(),
      governorate: data.governorate || 'القاهرة (Cairo)',
      city_area: data.city_area || 'مدينة نصر',
      customer_address: data.customer_address.trim(),
      customer_landmark: data.customer_landmark?.trim() || null,
      cod_amount: Number(data.cod_amount) || 0,
      shipping_fee: Number(data.shipping_fee) || 0,
      delivery_date: data.delivery_date,
      delivery_from: data.delivery_from,
      delivery_to: data.delivery_to,
      notes: data.notes?.trim() || null,
      status: initialStatus,
      confirmation_token: token,
      customer_response_status: 'pending' as CustomerResponseStatus,
      assigned_at: data.courier_id ? new Date().toISOString() : null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let created: any = null;
    const { data: resData, error } = await supabase.from('orders').insert([newOrder]).select().single();
    if (error) {
      // If shipping_fee column doesn't exist yet in Supabase, retry without it
      if (error.message?.includes('shipping_fee')) {
        const { shipping_fee, ...safeOrder } = newOrder;
        const retryRes = await supabase.from('orders').insert([safeOrder]).select().single();
        if (retryRes.error) throw new Error(retryRes.error.message || 'فشل حفظ الشحنة في قاعدة البيانات');
        created = retryRes.data;
      } else {
        throw new Error(error.message || 'فشل حفظ الشحنة في قاعدة البيانات');
      }
    } else {
      created = resData;
    }

    // 3. Create initial audit event
    await this.addOrderEvent(companyId, {
      order_id: created.id,
      event_type: 'created',
      actor: 'admin',
      actor_name: 'مدير النظام',
      details: `تم إنشاء الشحنة رقم ${created.order_number} بنجاح`,
    });

    if (data.courier_id) {
      await this.addOrderEvent(companyId, {
        order_id: created.id,
        event_type: 'courier_assigned',
        actor: 'admin',
        actor_name: 'مدير النظام',
        details: 'تم تعيين المندوب لتوصيل الشحنة',
      });
      await this.addNotification(companyId, {
        recipient_role: 'courier',
        recipient_courier_id: data.courier_id,
        type: 'order_assigned',
        title: 'شحنة جديدة مسندة إليك',
        message: `تم إسناد الشحنة رقم ${created.order_number} إليك للتوصيل`,
        order_id: created.id,
        order_number: created.order_number,
      });
    }

    notifyOrderUpdated(created.id);
    return created as Order;
  },

  async updateOrder(companyId: string, id: string, data: Partial<Order>): Promise<Order | null> {
    // A delivered shipment has already been paid for and collected. Changing
    // its money after the fact moves the merchant's balance and the reports
    // while the courier still holds the cash he actually collected, so the
    // money fields are locked once the shipment is delivered.
    const existing = await this.getOrderById(companyId, id);
    if (existing && existing.status === 'delivered') {
      const moneyChanged =
        (data.cod_amount !== undefined && Number(data.cod_amount) !== Number(existing.cod_amount)) ||
        (data.shipping_fee !== undefined && Number(data.shipping_fee) !== Number(existing.shipping_fee));
      if (moneyChanged) {
        throw new Error('الشحنة مسلّمة بالفعل وتم تحصيل مبلغها. لا يمكن تعديل مبلغ التحصيل أو مصاريف الشحن بعد التسليم — سجّل مرتجعًا أو قيدًا يدويًا بدلًا من ذلك.');
      }
    }

    const { data: updated, error } = await supabase
      .from('orders')
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .select()
      .single();

    if (error) return null;
    notifyOrderUpdated(id);
    return updated as Order;
  },

  /**
   * Write the ledger rows a delivered order owes the merchant: the COD credit
   * and the shipping-fee debit. Safe to call twice — existing rows are kept.
   */
  async ensureDeliveredOrderLedger(companyId: string, order: any, actorName = 'نظام التوصيل') {
    if (!order?.merchant_id) return;
    try {
      const { data: rows } = await supabase
        .from('merchant_transactions')
        .select('type')
        .eq('merchant_id', order.merchant_id)
        .eq('reference_order_id', order.id);
      const have = new Set((rows || []).map((r: any) => String(r.type || '').toUpperCase()));
      const entries: Array<{ type: string; amount: number; description: string }> = [];
      if (!have.has('CREDIT_TO_MERCHANT') && Number(order.cod_amount) > 0) {
        entries.push({
          type: 'CREDIT_TO_MERCHANT',
          amount: Number(order.cod_amount),
          description: `تحصيل مبلغ COD للشحنة المسلمة رقم ${order.order_number}`,
        });
      }
      if (!have.has('SHIPPING_FEE') && Number(order.shipping_fee) > 0) {
        entries.push({
          type: 'SHIPPING_FEE',
          amount: Number(order.shipping_fee),
          description: `مصاريف شحن الشحنة المسلمة رقم ${order.order_number}`,
        });
      }
      for (const entry of entries) {
        await this.addMerchantTransaction(companyId, {
          merchant_id: order.merchant_id,
          transaction_type: entry.type,
          direction: entry.type === 'SHIPPING_FEE' ? 'debit' : 'credit',
          amount: entry.amount,
          reference_type: 'order',
          reference_id: order.id,
          order_id: order.id,
          order_number: order.order_number,
          description: entry.description,
          created_by: actorName,
        });
      }
    } catch (err) {
      console.warn('Delivered-order ledger warning:', err);
    }
  },

  async updateOrderStatus(
    companyId: string, 
    orderId: string, 
    newStatus: OrderStatus, 
    options?: {
      courierId?: string | null;
      actorName?: string;
      actorRole?: 'admin' | 'courier' | 'customer';
      failureReason?: DeliveryFailureReason | string;
      failureNotes?: string;
      notes?: string;
      cancellationSource?: 'admin' | 'courier' | 'customer' | 'merchant';
    }
  ): Promise<Order | null> {
    const order = await this.getOrderById(companyId, orderId);
    if (!order) throw new Error('الشحنة غير موجودة');

    const updates: any = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };

    if (options?.courierId !== undefined) {
      updates.courier_id = options.courierId;
      if (options.courierId && !order.assigned_at) {
        updates.assigned_at = new Date().toISOString();
      }
    }

    if (newStatus === 'out_for_delivery') {
      updates.delivery_started_at = new Date().toISOString();
    } else if (newStatus === 'delivered') {
      updates.delivered_at = new Date().toISOString();
      updates.delivered_by = options?.actorName || 'مندوب التوصيل';
      updates.delivered_by_courier_id = options?.courierId || order.courier_id;

      // Keep the merchant ledger complete and idempotent: one COD credit and
      // one shipping-fee debit per delivered order, never two.
      await this.ensureDeliveredOrderLedger(companyId, order, options?.actorName || 'نظام التوصيل');
    } else if (newStatus === 'failed') {
      const failureNoteText = options?.failureNotes || options?.notes || null;
      updates.failed_at = new Date().toISOString();
      updates.failed_by = options?.actorName || 'مندوب التوصيل';
      updates.failure_reason = options?.failureReason || 'other';
      updates.failure_notes = failureNoteText;
      updates.failure_note = failureNoteText;
    } else if (newStatus === 'cancelled') {
      updates.cancellation_timestamp = new Date().toISOString();
      updates.cancellation_source = options?.cancellationSource || 'admin';
    }

    let updated: any = null;
    let updateError: any = null;

    // 1. Primary update attempt
    const attempt = await supabase
      .from('orders')
      .update(updates)
      .eq('id', orderId)
      .eq('company_id', companyId)
      .select()
      .single();

    if (attempt.error) {
      const errMsg = attempt.error.message || '';
      // PostgREST Schema Cache fallback: if a specific column is missing from remote cache
      if (errMsg.includes("Could not find the '") || errMsg.includes("column of 'orders' in the schema cache")) {
        console.warn('PostgREST schema cache mismatch detected, executing compatible fallback retry:', errMsg);
        const fallbackUpdates = { ...updates };

        if (errMsg.includes("'failure_note'")) {
          delete fallbackUpdates.failure_note;
        }
        if (errMsg.includes("'failure_notes'")) {
          delete fallbackUpdates.failure_notes;
        }
        if (errMsg.includes("'failed_by'")) {
          delete fallbackUpdates.failed_by;
        }
        if (errMsg.includes("'failed_at'")) {
          delete fallbackUpdates.failed_at;
        }
        if (errMsg.includes("'failure_reason'")) {
          delete fallbackUpdates.failure_reason;
        }

        const retryAttempt = await supabase
          .from('orders')
          .update(fallbackUpdates)
          .eq('id', orderId)
          .eq('company_id', companyId)
          .select()
          .single();

        if (!retryAttempt.error && retryAttempt.data) {
          updated = retryAttempt.data;
        } else {
          updateError = retryAttempt.error;
        }
      } else {
        updateError = attempt.error;
      }
    } else {
      updated = attempt.data;
    }

    if (updateError || !updated) {
      throw new Error(updateError?.message || 'فشل تحديث حالة الشحنة');
    }

    // 2. Audit Event
    let eventType: any = 'status_changed';
    let detailMsg = `تم تغيير حالة الشحنة إلى ${orderStatusLabelAr(newStatus)}`;
    if (newStatus === 'out_for_delivery') {
      eventType = 'out_for_delivery';
      detailMsg = 'المندوب خرج لتسليم الشحنة للعميل';
    } else if (newStatus === 'delivered') {
      eventType = 'delivered';
      detailMsg = `تم تسليم الشحنة بنجاح واستلام مبلغ ${order.cod_amount} ج.م`;
    } else if (newStatus === 'failed') {
      eventType = 'failed';
      const reasonLabel = getFailureReasonLabel(options?.failureReason, true);
      const notePart = (options?.failureNotes || options?.notes) ? ` - ملاحظات: ${options?.failureNotes || options?.notes}` : '';
      detailMsg = `تعذر التسليم: ${reasonLabel}${notePart}`;
    }

    await this.addOrderEvent(companyId, {
      order_id: orderId,
      event_type: eventType,
      actor: options?.actorRole || 'admin',
      actor_name: options?.actorName || 'مدير النظام',
      details: detailMsg,
    });

    if (newStatus === 'failed') {
      const reasonLabel = getFailureReasonLabel(options?.failureReason, true);
      await this.addNotification(companyId, {
        recipient_role: 'admin',
        type: 'order_failed',
        title: 'تعثر في تسليم شحنة',
        message: `تعذر تسليم الشحنة رقم ${order.order_number} (${reasonLabel})`,
        order_id: order.id,
        order_number: order.order_number,
      }).catch(err => console.warn('Notification insert notice:', err));
    }

    notifyOrderUpdated(orderId);
    return updated as Order;
  },

  async deleteOrder(companyId: string, id: string): Promise<boolean> {
    const { error } = await supabase.from('orders').delete().eq('id', id).eq('company_id', companyId);
    if (error) return false;
    notifyOrderUpdated(id);
    return true;
  },

  // ==========================================
  // CUSTOMER CONFIRMATION & SELF SERVICE
  // ==========================================
  async recordCustomerLinkOpened(token: string): Promise<void> {
    // The public shipment RPC already records the open counter and the audit
    // event server-side, so there is nothing to write from the browser.
    void token;
  },

  async customerConfirmDelivery(token: string, note?: string): Promise<{ success: boolean; order?: Order; error?: string }> {
    const { ok, data } = await safeFetchJson<any>(`/api/customer/shipment/${encodeURIComponent(token)}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: note || null }),
    });
    if (ok && data?.success) {
      return { success: true, order: (data.order || data.shipment) as Order };
    }
    return { success: false, error: data?.error || 'تعذر تأكيد الموعد' };
  },

  async customerRescheduleDelivery(token: string, newDate: string, newFrom: string, newTo: string, note?: string): Promise<{ success: boolean; order?: Order; error?: string }> {
    const { ok, data } = await safeFetchJson<any>(`/api/customer/shipment/${encodeURIComponent(token)}/reschedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ new_date: newDate, new_from: newFrom, new_to: newTo, note: note || null }),
    });
    if (ok && data?.success) {
      return { success: true, order: (data.order || data.shipment) as Order };
    }
    return { success: false, error: data?.error || 'تعذر تعديل موعد الاستلام' };
  },

  async customerCancelDelivery(token: string, reason?: string): Promise<{ success: boolean; order?: Order; error?: string }> {
    const { ok, data } = await safeFetchJson<any>(`/api/customer/shipment/${encodeURIComponent(token)}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: reason || null }),
    });
    if (ok && data?.success) {
      return { success: true, order: (data.order || data.shipment) as Order };
    }
    return { success: false, error: data?.error || 'تعذر إلغاء الشحنة' };
  },

  async recordWhatsAppSent(companyId: string, orderId: string, actor: 'admin' | 'courier', actorName?: string): Promise<void> {
    await supabase.from('orders').update({
      whatsapp_sent_at: new Date().toISOString(),
      confirmation_sent_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', orderId).eq('company_id', companyId);

    await this.addOrderEvent(companyId, {
      order_id: orderId,
      event_type: 'whatsapp_sent',
      actor,
      actor_name: actorName || (actor === 'admin' ? 'مدير النظام' : 'المندوب'),
      details: 'تم إرسال رسالة واتساب برابط التأكيد والتتبع للعميل',
    });

    notifyOrderUpdated(orderId);
  },

  // ==========================================
  // ORDER EVENTS & ACTIVITY LOGS
  // ==========================================
  async getOrderEvents(orderId: string): Promise<OrderEvent[]> {
    if (!orderId) return [];
    let { data, error } = await supabase
      .from('order_events')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false });

    if (error && error.message?.includes('created_at')) {
      const retry = await supabase
        .from('order_events')
        .select('*')
        .eq('order_id', orderId)
        .order('timestamp', { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.warn('Order events fetch notice:', error.message);
      return [];
    }
    return (data || []) as OrderEvent[];
  },

  async getAllOrderEvents(companyId: string, options?: { limit?: number; actor?: string; eventType?: string; startDate?: string; endDate?: string; search?: string }): Promise<OrderEvent[]> {
    if (!companyId) return [];
    let query = supabase.from('order_events').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    if (options?.actor && options.actor !== 'all') {
      query = query.eq('actor', options.actor);
    }
    if (options?.eventType && options.eventType !== 'all') {
      query = query.eq('event_type', options.eventType);
    }
    if (options?.startDate) {
      query = query.gte('created_at', options.startDate + 'T00:00:00.000Z');
    }
    if (options?.endDate) {
      query = query.lte('created_at', options.endDate + 'T23:59:59.999Z');
    }
    if (options?.search) {
      query = query.ilike('details', `%${options.search}%`);
    }
    if (options?.limit && options.limit > 0) {
      query = query.limit(options.limit);
    }
    const { data, error } = await query;
    if (error) {
      // Fallback to timestamp column if created_at failed
      if (error.message?.includes('created_at')) {
        let retryQuery = supabase.from('order_events').select('*').eq('company_id', companyId).order('timestamp', { ascending: false });
        if (options?.limit && options.limit > 0) retryQuery = retryQuery.limit(options.limit);
        const retry = await retryQuery;
        return (retry.data || []) as OrderEvent[];
      }
      return [];
    }
    return (data || []) as OrderEvent[];
  },

  async getOrderActivityLogs(companyId: string, filters?: { limit?: number; search?: string; actor?: string; eventType?: string; dateFrom?: string; dateTo?: string }): Promise<OrderEvent[]> {
    return this.getAllOrderEvents(companyId, filters);
  },

  async addOrderEvent(companyId: string, data: { order_id: string; return_id?: string; event_type: any; actor: any; actor_name?: string; details: string }): Promise<OrderEvent> {
    const nowIso = new Date().toISOString();
    const newEvent: any = {
      company_id: companyId,
      order_id: data.order_id,
      return_id: data.return_id || null,
      event_type: data.event_type,
      actor: data.actor,
      actor_name: data.actor_name || null,
      details: data.details,
      created_at: nowIso,
      timestamp: nowIso,
    };

    let { data: created, error } = await supabase.from('order_events').insert([newEvent]).select().single();
    if (error) {
      // Retry without timestamp or created_at if one doesn't exist in remote schema
      if (error.message?.includes('timestamp')) {
        const { timestamp, ...safeEvent } = newEvent;
        const retry = await supabase.from('order_events').insert([safeEvent]).select().single();
        created = retry.data;
      } else if (error.message?.includes('created_at')) {
        const { created_at, ...safeEvent } = newEvent;
        const retry = await supabase.from('order_events').insert([safeEvent]).select().single();
        created = retry.data;
      }
    }
    return (created || newEvent) as OrderEvent;
  },

  // ==========================================
  // RETURNS
  // ==========================================
  async getNextReturnNumber(companyId: string): Promise<string> {
    const rand = Math.floor(100 + Math.random() * 900);
    const timestamp = Date.now().toString().slice(-6);
    return `RET-${timestamp}-${rand}`;
  },

  async getReturns(companyId: string, courierIdFilter?: string | null, merchantIdFilter?: string | null): Promise<ReturnRecord[]> {
    if (!companyId) return [];
    let query = supabase.from('returns').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    if (courierIdFilter) {
      query = query.eq('courier_id', courierIdFilter);
    }
    if (merchantIdFilter) {
      query = query.eq('merchant_id', merchantIdFilter);
    }
    const { data, error } = await query;
    if (error) {
      console.error('Error fetching returns:', error);
      return [];
    }
    return (data || []) as ReturnRecord[];
  },

  async getReturnById(companyId: string, id: string): Promise<ReturnRecord | null> {
    if (!id) return null;
    const { data, error } = await supabase.from('returns').select('*').eq('id', id).eq('company_id', companyId).single();
    if (error) return null;
    return data as ReturnRecord;
  },

  async getReturnByOrderId(companyId: string, orderId: string): Promise<ReturnRecord | null> {
    if (!orderId) return null;
    const { data, error } = await supabase.from('returns').select('*').eq('order_id', orderId).eq('company_id', companyId).maybeSingle();
    if (error) return null;
    return data as ReturnRecord;
  },

  async createReturn(companyId: string, data: {
    order_id: string;
    return_number?: string;
    merchant_id?: string;
    courier_id?: string | null;
    customer_name: string;
    customer_phone: string;
    return_address: string;
    return_amount: number;
    return_shipping_cost: number;
    other_cost?: number;
    total_return_amount: number;
    return_cost_payer?: 'customer' | 'merchant' | 'none';
    return_cost_amount?: number;
    return_reason: ReturnReason;
    other_reason?: string;
    notes?: string;
    created_by: string;
    status?: ReturnStatus;
  }): Promise<ReturnRecord> {
    const returnNumber = data.return_number || await this.getNextReturnNumber(companyId);
    
    // Get original order for merchant
    const order = await this.getOrderById(companyId, data.order_id);
    const merchantId = data.merchant_id || order?.merchant_id || '';

    // If active session token exists, call secure backend API first
    if (typeof window !== 'undefined' && supabase) {
      try {
        const { data: sessData } = await supabase.auth.getSession();
        const token = sessData?.session?.access_token;
        if (token) {
          const { ok, data: json, error: apiErr } = await safeFetchJson<any>('/api/admin/create-return', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              order_id: data.order_id,
              courier_id: data.courier_id,
              return_shipping_cost: data.return_shipping_cost,
              other_cost: data.other_cost,
              total_return_amount: data.total_return_amount,
              return_cost_payer: data.return_cost_payer,
              return_cost_amount: data.return_cost_amount,
              return_reason: data.return_reason,
              other_reason: data.other_reason,
              notes: data.notes,
              status: data.status || 'created',
            }),
          });

          if (ok && json?.success && json.return) {
            notifyOrderUpdated(data.order_id);
            return json.return as ReturnRecord;
          } else if (json?.error || apiErr) {
            throw new Error(json?.error || apiErr || 'فشل إنشاء طلب الإرجاع');
          }
        }
      } catch (err: any) {
        if (err.message && (err.message.includes('غير مصرح') || err.message.includes('صلاحية') || err.message.includes('403'))) {
          throw err;
        }
      }
    }

    const newReturn = {
      company_id: companyId,
      order_id: data.order_id,
      merchant_id: merchantId,
      courier_id: data.courier_id || null,
      return_number: returnNumber,
      customer_name: data.customer_name.trim(),
      customer_phone: data.customer_phone.trim(),
      return_address: data.return_address.trim(),
      return_amount: Number(data.return_amount) || 0,
      return_shipping_cost: Number(data.return_shipping_cost) || 0,
      other_cost: Number(data.other_cost) || 0,
      total_return_amount: Number(data.total_return_amount) || 0,
      return_reason: data.return_reason,
      other_reason: data.other_reason?.trim() || null,
      notes: data.notes?.trim() || null,
      status: data.status || 'created',
      created_by: data.created_by,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: created, error } = await supabase.from('returns').insert([newReturn]).select().single();
    if (error) throw new Error(error.message || 'فشل إنشاء طلب الإرجاع');

    // The goods value only leaves the merchant's account when the order had
    // actually been delivered and collected.
    try {
      const orderForReturn = await this.getOrderById(companyId, data.order_id);
      const goodsValue = Number(data.return_amount || 0) + Number(data.other_cost || 0);
      if (merchantId && orderForReturn?.status === 'delivered' && goodsValue > 0) {
        await this.addMerchantTransaction(companyId, {
          merchant_id: merchantId,
          transaction_type: 'RETURN_GOODS',
          direction: 'debit',
          amount: goodsValue,
          reference_type: 'return',
          reference_id: created.id,
          return_id: created.id,
          return_number: created.return_number,
          description: `قيمة بضاعة مرتجعة رقم ${created.return_number}`,
          created_by: data.created_by,
        });
      }
    } catch (err) {
      console.warn('Return goods transaction error:', err);
    }

    // Add debit transaction to merchant for return costs if applicable
    if (merchantId && Number(data.return_shipping_cost) > 0) {
      await this.addMerchantTransaction(companyId, {
        merchant_id: merchantId,
        transaction_type: 'RETURN_COST',
        direction: 'debit',
        amount: Number(data.return_shipping_cost),
        reference_type: 'return',
        reference_id: created.id,
        return_id: created.id,
        return_number: created.return_number,
        description: `تكلفة شحن مرتجع رقم ${created.return_number}`,
        created_by: data.created_by,
      }).catch(err => console.warn('Return cost transaction error:', err));
    }

    await this.addOrderEvent(companyId, {
      order_id: data.order_id,
      return_id: created.id,
      event_type: 'return_created',
      actor: 'admin',
      actor_name: data.created_by,
      details: `تم إنشاء طلب إرجاع رقم ${created.return_number}`,
    });

    notifyOrderUpdated(data.order_id);
    return created as ReturnRecord;
  },

  async updateReturn(companyId: string, id: string, updates: Partial<ReturnRecord>, actorContext?: { role: string; name: string }): Promise<ReturnRecord | null> {
    const { data: updated, error } = await supabase
      .from('returns')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .select()
      .single();

    if (error) return null;
    notifyOrderUpdated(updated.order_id);
    return updated as ReturnRecord;
  },

  async updateReturnStatus(companyId: string, returnId: string, targetStatus: ReturnStatus, actorContext?: { role: string; name: string }): Promise<ReturnRecord | null> {
    const updates: any = {
      status: targetStatus,
      updated_at: new Date().toISOString(),
    };
    if (targetStatus === 'returned') {
      updates.returned_at = new Date().toISOString();
      updates.returned_by = actorContext?.name || 'مندوب التوصيل';
    }

    const { data: updated, error } = await supabase
      .from('returns')
      .update(updates)
      .eq('id', returnId)
      .eq('company_id', companyId)
      .select()
      .single();

    if (error || !updated) throw new Error('فشل تحديث حالة المرتجع');
    notifyOrderUpdated(updated.order_id);
    return updated as ReturnRecord;
  },

  async getReturnMetrics(companyId: string, courierId?: string | null, merchantId?: string | null) {
    const list = await this.getReturns(companyId, courierId, merchantId);
    return {
      totalReturns: list.length,
      createdCount: list.filter(r => r.status === 'created').length,
      withCourierCount: list.filter(r => r.status === 'with_courier').length,
      returnedCount: list.filter(r => r.status === 'returned').length,
      cancelledCount: list.filter(r => r.status === 'cancelled').length,
      totalReturnValue: returnsTotalValue(list),
    };
  },

  // ==========================================
  // NOTIFICATIONS
  // ==========================================
  async getNotifications(companyId: string, filter?: { role?: 'admin' | 'courier'; courierId?: string; unreadOnly?: boolean }): Promise<AppNotification[]> {
    if (!companyId) return [];
    let query = supabase.from('notifications').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    if (filter?.role) {
      query = query.eq('recipient_role', filter.role);
    }
    if (filter?.courierId) {
      query = query.eq('recipient_courier_id', filter.courierId);
    }
    if (filter?.unreadOnly) {
      query = query.eq('read', false);
    }
    const { data, error } = await query;
    if (error) return [];
    return (data || []) as AppNotification[];
  },

  async addNotification(companyId: string, data: Omit<AppNotification, 'id' | 'created_at' | 'read' | 'company_id'>): Promise<AppNotification> {
    const newNotif = {
      ...data,
      company_id: companyId,
      read: false,
      created_at: new Date().toISOString(),
    };

    const { data: created, error } = await supabase.from('notifications').insert([newNotif]).select().single();
    if (error) {
      console.warn('Notification insert error:', error);
    }
    notifyOrderUpdated(data.order_id);
    return (created || newNotif) as AppNotification;
  },

  async markNotificationAsRead(companyId: string, notifId: string): Promise<boolean> {
    const { error } = await supabase.from('notifications').update({ read: true }).eq('id', notifId).eq('company_id', companyId);
    if (error) return false;
    notifyOrderUpdated();
    return true;
  },

  async markAllNotificationsAsRead(companyId: string, filter?: { role?: 'admin' | 'courier'; courierId?: string }): Promise<boolean> {
    let query = supabase.from('notifications').update({ read: true }).eq('company_id', companyId).eq('read', false);
    if (filter?.role) {
      query = query.eq('recipient_role', filter.role);
    }
    if (filter?.courierId) {
      query = query.eq('recipient_courier_id', filter.courierId);
    }
    const { error } = await query;
    if (error) return false;
    notifyOrderUpdated();
    return true;
  },

  // ==========================================
  // DELIVERY SLOTS (STORED IN COMPANY RECORD)
  // ==========================================
  async getDeliverySlots(companyId: string): Promise<DeliverySlot[]> {
    const company = await this.getCompanyById(companyId);
    if (company && company.delivery_slots && Array.isArray(company.delivery_slots) && company.delivery_slots.length > 0) {
      return company.delivery_slots;
    }
    return DEFAULT_DELIVERY_SLOTS;
  },

  async saveDeliverySlots(companyId: string, slots: DeliverySlot[]): Promise<Company> {
    const updated = await this.updateCompany(companyId, { delivery_slots: slots });
    if (!updated) throw new Error('فشل حفظ فترات التوصيل');
    return updated;
  },

  async updateDeliverySlots(companyId: string, slots: DeliverySlot[]): Promise<Company> {
    return this.saveDeliverySlots(companyId, slots);
  },

  async addDeliverySlot(companyId: string, slotData: Omit<DeliverySlot, 'id'>): Promise<DeliverySlot> {
    const slots = await this.getDeliverySlots(companyId);
    const newSlot: DeliverySlot = {
      id: `slot-${Date.now()}`,
      ...slotData,
    };
    slots.push(newSlot);
    await this.saveDeliverySlots(companyId, slots);
    return newSlot;
  },

  async updateDeliverySlot(companyId: string, slotId: string, updates: Partial<DeliverySlot>): Promise<DeliverySlot> {
    const slots = await this.getDeliverySlots(companyId);
    const index = slots.findIndex(s => s.id === slotId);
    if (index === -1) throw new Error('فترة التوصيل غير موجودة');
    slots[index] = { ...slots[index], ...updates };
    await this.saveDeliverySlots(companyId, slots);
    return slots[index];
  },

  async toggleDeliverySlot(companyId: string, slotId: string): Promise<DeliverySlot | null> {
    const slots = await this.getDeliverySlots(companyId);
    const index = slots.findIndex(s => s.id === slotId);
    if (index === -1) return null;
    slots[index].is_active = !slots[index].is_active;
    await this.saveDeliverySlots(companyId, slots);
    return slots[index];
  },

  async deleteDeliverySlot(companyId: string, slotId: string): Promise<boolean> {
    const slots = await this.getDeliverySlots(companyId);
    const filtered = slots.filter(s => s.id !== slotId);
    if (filtered.length === slots.length) return false;
    await this.saveDeliverySlots(companyId, filtered);
    return true;
  },

  // ==========================================
  // SHIPPING PRICING SETTINGS
  // ==========================================
  async getCompanyShippingPricing(companyId: string): Promise<ShippingPricingSettings> {
    if (!companyId) return DEFAULT_SHIPPING_PRICING;
    // Check localStorage cache first
    try {
      const cached = localStorage.getItem(`delixa_shipping_pricing_${companyId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.pricing_model) return parsed;
      }
    } catch (_) {}

    const company = await this.getCompanyById(companyId);
    if (company && company.shipping_pricing) {
      return company.shipping_pricing;
    }
    return DEFAULT_SHIPPING_PRICING;
  },

  async saveCompanyShippingPricing(companyId: string, pricing: ShippingPricingSettings): Promise<boolean> {
    if (!companyId) return false;
    try {
      localStorage.setItem(`delixa_shipping_pricing_${companyId}`, JSON.stringify(pricing));
    } catch (_) {}

    const { error } = await supabase.from('companies').update({
      shipping_pricing: pricing,
      updated_at: new Date().toISOString()
    }).eq('id', companyId);

    if (error) {
      console.warn('Company shipping pricing update notice:', error.message);
    }
    return true;
  },

  // ==========================================
  // COURIER SETTLEMENTS & COLLECTIONS
  // ==========================================
  async getSettlements(companyId: string, courierId?: string): Promise<CourierSettlement[]> {
    if (!companyId) return [];
    let query = supabase.from('courier_settlements').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    if (courierId) {
      query = query.eq('courier_id', courierId);
    }
    const { data, error } = await query;
    if (error) {
      console.warn('Settlements query notice:', error.message);
      return [];
    }
    return (data || []).map((row: any) => ({
      id: row.id,
      company_id: row.company_id,
      courier_id: row.courier_id,
      settlement_number: row.settlement_number || '',
      expected_amount: Number(row.expected_amount ?? row.total_amount ?? 0),
      received_amount: Number(row.received_amount ?? row.total_amount ?? row.amount ?? 0),
      remaining_amount: Number(row.remaining_amount ?? 0),
      settled_by: row.settled_by || '',
      settled_by_profile_id: row.settled_by_profile_id,
      notes: row.notes || undefined,
      created_at: row.created_at || new Date().toISOString(),
    })) as CourierSettlement[];
  },

  async getSettlementById(companyId: string, id: string): Promise<CourierSettlement | null> {
    if (!companyId || !id) return null;
    const { data, error } = await supabase.from('courier_settlements').select('*').eq('id', id).eq('company_id', companyId).maybeSingle();
    if (error || !data) return null;
    const row = data as any;
    return {
      id: row.id,
      company_id: row.company_id,
      courier_id: row.courier_id,
      settlement_number: row.settlement_number || '',
      expected_amount: Number(row.expected_amount ?? row.total_amount ?? 0),
      received_amount: Number(row.received_amount ?? row.total_amount ?? row.amount ?? 0),
      remaining_amount: Number(row.remaining_amount ?? 0),
      settled_by: row.settled_by || '',
      settled_by_profile_id: row.settled_by_profile_id,
      notes: row.notes || undefined,
      created_at: row.created_at || new Date().toISOString(),
    } as CourierSettlement;
  },

  async getNextSettlementNumber(companyId: string): Promise<string> {
    const rand = Math.floor(100 + Math.random() * 900);
    const timestamp = Date.now().toString().slice(-6);
    return `SET-CR-${timestamp}-${rand}`;
  },

  async getCourierCollectionSummary(companyId: string, courierId: string): Promise<CourierCollectionSummary | null> {
    if (!companyId || !courierId) return null;
    const courier = await this.getCourierById(companyId, courierId);
    if (!courier) return null;

    const [orders, settlements] = await Promise.all([
      this.getOrders(companyId, courierId),
      this.getSettlements(companyId, courierId),
    ]);

    const deliveredCodOrders = orders.filter(o => o.status === 'delivered');
    const totalDeliveredCod = deliveredCodOrders.reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);
    const totalSettledAmount = settlements.reduce((sum, s) => sum + (Number(s.received_amount ?? (s as any).total_amount) || 0), 0);
    // Not clamped: a courier who paid more than he collected carries a negative
    // balance (credit in his favour) instead of it silently disappearing.
    const currentOutstandingBalance = totalDeliveredCod - totalSettledAmount;
    const lastSettlementDate = settlements.length > 0 ? settlements[0].created_at : null;

    return {
      courier_id: courier.id,
      courier,
      total_delivered_cod: Math.round(totalDeliveredCod * 100) / 100,
      total_settled_amount: Math.round(totalSettledAmount * 100) / 100,
      current_outstanding_balance: Math.round(currentOutstandingBalance * 100) / 100,
      delivered_cod_orders_count: deliveredCodOrders.length,
      delivered_cod_orders: deliveredCodOrders,
      settlements_count: settlements.length,
      last_settlement_date: lastSettlementDate,
    };
  },

  async getAllCouriersCollections(companyId: string): Promise<CourierCollectionSummary[]> {
    if (!companyId) return [];
    const couriers = await this.getCouriers(companyId);
    const summaries = await Promise.all(
      couriers.map(c => this.getCourierCollectionSummary(companyId, c.id))
    );
    return summaries.filter((s): s is CourierCollectionSummary => s !== null);
  },

  async getOutstandingCollectionsTotal(companyId: string): Promise<{ totalOutstanding: number; couriersWithDebtCount: number }> {
    const summaries = await this.getAllCouriersCollections(companyId);
    // Negative balances are credits in the courier's favour and must not net
    // down the money that is still in other couriers' hands.
    const totalOutstanding = summaries.reduce((sum, s) => sum + Math.max(0, s.current_outstanding_balance), 0);
    const couriersWithDebtCount = summaries.filter(s => s.current_outstanding_balance > 0).length;
    return {
      totalOutstanding: Math.round(totalOutstanding * 100) / 100,
      couriersWithDebtCount,
    };
  },

  async createSettlement(
    companyId: string,
    data: {
      courier_id: string;
      received_amount: number;
      settled_by: string;
      notes?: string;
    }
  ): Promise<CourierSettlement> {
    if (!companyId) throw new Error('معرف الشركة مطلوب لإجراء التسوية');
    const summary = await this.getCourierCollectionSummary(companyId, data.courier_id);
    if (!summary) throw new Error('تعذر احتساب مبالغ التحصيلات الحالية للمندوب');

    const received = Number(data.received_amount);
    if (isNaN(received) || received <= 0) {
      throw new Error('يرجى إدخال مبلغ توريد صحيح أكبر من الصفر');
    }

    const settlementNumber = await this.getNextSettlementNumber(companyId);
    let created: any = null;

    // Use only columns known to exist in the live database schema
    const minimalPayload: Record<string, any> = {
      company_id: companyId,
      courier_id: data.courier_id,
      settlement_number: settlementNumber,
      expected_amount: summary.current_outstanding_balance,
      received_amount: received,
      remaining_amount: Math.max(0, summary.current_outstanding_balance - received),
      notes: data.notes?.trim() || null,
      settled_by: data.settled_by,
      created_at: new Date().toISOString()
    };

    const res1 = await supabase.from('courier_settlements').insert([minimalPayload]).select().single();
    
    if (!res1.error) {
      created = res1.data;
    } else {
      // Fallback for extremely legacy schemas that only have total_amount and missing others
      const legacyPayload: Record<string, any> = {
        company_id: companyId,
        courier_id: data.courier_id,
        settlement_number: settlementNumber,
        total_amount: received,
        orders_count: summary.delivered_cod_orders_count,
        notes: data.notes?.trim() || null,
        settled_by: data.settled_by,
        created_at: new Date().toISOString()
      };
      
      const res2 = await supabase.from('courier_settlements').insert([legacyPayload]).select().single();
      if (!res2.error) {
        created = res2.data;
      } else {
        throw new Error(getErrorMessage(res1.error, 'فشل تسجيل التسوية في قاعدة البيانات'));
      }
    }

    notifyOrderUpdated();
    return {
      id: created?.id || generateId(),
      company_id: companyId,
      courier_id: data.courier_id,
      settlement_number: settlementNumber,
      expected_amount: summary.current_outstanding_balance,
      received_amount: received,
      remaining_amount: Math.max(0, summary.current_outstanding_balance - received),
      settled_by: data.settled_by,
      notes: data.notes,
      created_at: created?.created_at || new Date().toISOString(),
    };
  },

  // ==========================================
  // MERCHANT TRANSACTIONS & SETTLEMENTS
  // ==========================================
  async getMerchantTransactions(companyId: string, merchantId?: string): Promise<MerchantTransaction[]> {
    if (!companyId) return [];
    let query = supabase.from('merchant_transactions').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    if (merchantId) {
      query = query.eq('merchant_id', merchantId);
    }
    const { data, error } = await query;
    if (error) return [];
    // Legacy rows store type: 'CREDIT_TO_MERCHANT' | 'RETURN_COST' and have no
    // running balance column; normalise both here so every screen agrees.
    return ledgerWithRunningBalance((data || []) as any[]) as unknown as MerchantTransaction[];
  },

  async addMerchantTransaction(
    companyId: string,
    data: {
      merchant_id: string;
      transaction_type: any;
      direction: 'credit' | 'debit';
      amount: number;
      reference_type?: any;
      reference_id?: string;
      order_id?: string;
      order_number?: string;
      return_id?: string;
      return_number?: string;
      description: string;
      created_by: string;
    }
  ): Promise<MerchantTransaction> {
    const newTx = {
      company_id: companyId,
      merchant_id: data.merchant_id,
      type: data.transaction_type,
      amount: Number(data.amount) || 0,
      description: data.description,
      reference_order_id: data.order_id || (data.reference_type === 'order' ? data.reference_id : null),
      reference_return_id: data.return_id || (data.reference_type === 'return' ? data.reference_id : null),
      created_by: data.created_by,
      created_at: new Date().toISOString(),
    };

    const { data: created, error } = await supabase.from('merchant_transactions').insert([newTx]).select().single();
    if (error) {
      console.warn('Merchant transaction insert notice:', error);
    }
    notifyOrderUpdated();
    return {
      id: created?.id || generateId(),
      company_id: companyId,
      merchant_id: data.merchant_id,
      transaction_type: data.transaction_type,
      direction: data.direction,
      amount: Number(data.amount) || 0,
      reference_type: data.reference_type || 'manual',
      description: data.description,
      created_by: data.created_by,
      created_at: created?.created_at || new Date().toISOString(),
    };
  },

  async getMerchantSettlements(companyId: string, merchantId?: string): Promise<MerchantSettlement[]> {
    if (!companyId) return [];
    let query = supabase.from('merchant_settlements').select('*').eq('company_id', companyId).order('created_at', { ascending: false });
    if (merchantId) {
      query = query.eq('merchant_id', merchantId);
    }
    const { data, error } = await query;
    if (error) return [];
    return (data || []) as MerchantSettlement[];
  },

  async getNextMerchantSettlementNumber(companyId: string): Promise<string> {
    const rand = Math.floor(100 + Math.random() * 900);
    const timestamp = Date.now().toString().slice(-6);
    return `SET-M-${timestamp}-${rand}`;
  },

  async createMerchantSettlement(
    companyId: string,
    data: {
      merchant_id: string;
      settlementType: 'payout_to_merchant' | 'debt_collection' | 'net_settlement';
      amount: number;
      payment_method?: string;
      reference_number?: string;
      notes?: string;
      settled_by: string;
    }
  ): Promise<MerchantSettlement> {
    const settlementNumber = await this.getNextMerchantSettlementNumber(companyId);
    const amount = Number(data.amount) || 0;

    const minimalSet: Record<string, any> = {
      company_id: companyId,
      merchant_id: data.merchant_id,
      settlement_number: settlementNumber,
      settlement_type: data.settlementType,
      type: data.settlementType,
      amount,
      paid_amount: amount,
      payment_method: data.payment_method || 'cash',
      notes: data.notes?.trim() || null,
      settled_by: data.settled_by,
      created_at: new Date().toISOString()
    };

    let created: any = null;
    const { data: resData, error } = await supabase.from('merchant_settlements').insert([minimalSet]).select().single();
    
    if (error) {
      // Fallback for extremely legacy schemas that had total_cod, total_shipping_fees, net_paid_amount
      const legacySet: Record<string, any> = {
        company_id: companyId,
        merchant_id: data.merchant_id,
        settlement_number: settlementNumber,
        type: data.settlementType,
        amount,
        total_cod: amount,
        total_shipping_fees: 0,
        total_return_costs: 0,
        net_paid_amount: amount,
        payment_method: data.payment_method || 'cash',
        notes: data.notes?.trim() || null,
        settled_by: data.settled_by,
        created_at: new Date().toISOString()
      };
      
      const retryRes = await supabase.from('merchant_settlements').insert([legacySet]).select().single();
      if (retryRes.error) {
        throw new Error(getErrorMessage(error, 'فشل حفظ تسوية التاجر'));
      }
      created = retryRes.data;
    } else {
      created = resData;
    }

    // Also record transaction
    await this.addMerchantTransaction(companyId, {
      merchant_id: data.merchant_id,
      transaction_type: 'MERCHANT_SETTLEMENT',
      direction: data.settlementType === 'payout_to_merchant' ? 'debit' : 'credit',
      amount,
      description: `تسوية حساب تاجر رقم ${settlementNumber}`,
      created_by: data.settled_by,
    }).catch(err => console.warn('Transaction record warning:', err));

    notifyOrderUpdated();
    return {
      id: created?.id || generateId(),
      company_id: companyId,
      merchant_id: data.merchant_id,
      settlement_number: settlementNumber,
      settlement_type: data.settlementType,
      expected_amount: amount,
      paid_amount: amount,
      remaining_amount: 0,
      payment_method: data.payment_method,
      settled_by: data.settled_by,
      notes: data.notes,
      created_at: created?.created_at || new Date().toISOString(),
    };
  },

  async getMerchantFinancialSummary(companyId: string, merchantId: string): Promise<MerchantFinancialSummary | null> {
    if (!companyId || !merchantId) return null;
    const merchant = await this.getMerchantById(companyId, merchantId);
    if (!merchant) return null;

    const [orders, returns, settlements, firstTxs] = await Promise.all([
      this.getOrders(companyId, null, merchantId),
      this.getReturns(companyId, null, merchantId),
      this.getMerchantSettlements(companyId, merchantId),
      this.getMerchantTransactions(companyId, merchantId),
    ]);

    // A shipment delivered from the courier app writes its ledger rows under
    // the courier's session, which the row-level rules refuse, so the merchant
    // can end up with a correct balance and an empty movement history. Fill
    // the missing rows here; the writer skips orders that already have them.
    let txs = firstTxs;
    const withRows = new Set((txs || []).map((t: any) => String(t?.reference_order_id || '')).filter(Boolean));
    const missing = orders.filter((o: any) => o.status === 'delivered' && o.merchant_id && !withRows.has(String(o.id)));
    if (missing.length > 0) {
      for (const order of missing) {
        await this.ensureDeliveredOrderLedger(companyId, order, 'نظام التوصيل');
      }
      txs = await this.getMerchantTransactions(companyId, merchantId);
    }

    const deliveredOrders = orders.filter(o => o.status === 'delivered');
    const deliveredCodSum = deliveredOrders.reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);
    const deliveredShippingFees = deliveredOrders.reduce((sum, o) => sum + (Number(o.shipping_fee) || 0), 0);

    // Returns debit the merchant for the goods the customer got back plus the
    // return cost only when the merchant bears it (RETURN_COST ledger rows).
    const totalReturnFees = returnsDebitTotal(returns as any, txs as any, new Set(deliveredOrders.map(o => o.id)));

    // The balance has to hold even when nothing wrote ledger rows: the
    // delivered COD and its shipping fee are facts of the orders, and the
    // return debit is a fact of the returns. merchantPosition reads those and
    // still counts settlements and manual entries, and it skips the automatic
    // COD credit rows so a ledger that does carry them is never counted twice.
    const netPosition = merchantPosition({
      deliveredCod: deliveredCodSum,
      deliveredShipping: deliveredShippingFees,
      returnsDebit: totalReturnFees,
      settlements: settlements as any[],
      transactions: txs as any[],
    });

    let settledToMerchant = 0;
    let collectedFromMerchant = 0;
    for (const s of settlements as any[]) {
      const effect = settlementEffect(s);
      if (effect.direction === 'debit') settledToMerchant += effect.amount;
      else collectedFromMerchant += effect.amount;
    }
    const payoutsSum = settledToMerchant;

    const lastSettlement = settlements.length > 0 ? settlements[0].created_at : null;

    return {
      merchant_id: merchant.id,
      merchant,
      amount_due_to_merchant: netPosition > 0 ? netPosition : 0,
      merchant_debt_to_company: netPosition < 0 ? Math.abs(netPosition) : 0,
      net_position: netPosition,
      net_balance: netPosition,
      total_cod_earned: deliveredCodSum,
      total_shipping_fees: deliveredShippingFees,
      total_delivered_orders: deliveredOrders.length,
      total_returns_debited: totalReturnFees,
      total_settled_paid: payoutsSum,
      total_orders_count: orders.length,
      delivered_orders_count: deliveredOrders.length,
      returns_count: returns.length,
      settlements_count: settlements.length,
      transactions_count: txs.length,
      last_settlement_date: lastSettlement,
    };
  },

  async getAllMerchantsFinancialSummaries(companyId: string): Promise<MerchantFinancialSummary[]> {
    if (!companyId) return [];
    const merchants = await this.getMerchants(companyId);
    const summaries = await Promise.all(
      merchants.map(m => this.getMerchantFinancialSummary(companyId, m.id))
    );
    return summaries.filter((s): s is MerchantFinancialSummary => s !== null);
  },

  // ==========================================
  // METRICS & DASHBOARDS
  // ==========================================
  async getAdminMetrics(companyId: string) {
    const [orders, returns, couriers, merchants, colTotal, recentEvents] = await Promise.all([
      this.getOrders(companyId),
      this.getReturns(companyId),
      this.getCouriers(companyId),
      this.getMerchants(companyId),
      this.getOutstandingCollectionsTotal(companyId),
      this.getAllOrderEvents(companyId, { limit: 15 }),
    ]);

    const totalOrders = orders.length;
    const pendingOrders = orders.filter(o => o.status === 'pending').length;
    const assignedOrders = orders.filter(o => o.status === 'assigned').length;
    const outForDeliveryOrders = orders.filter(o => o.status === 'out_for_delivery').length;
    const deliveredOrders = orders.filter(o => o.status === 'delivered').length;
    const failedOrders = orders.filter(o => o.status === 'failed').length;
    const cancelledOrders = orders.filter(o => o.status === 'cancelled').length;

    const totalCodAmount = orders.reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);
    const totalCodDelivered = orders
      .filter(o => o.status === 'delivered')
      .reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);

    const activeCouriers = couriers.filter(c => c.status === 'active').length;
    const activeMerchants = merchants.filter(m => m.status === 'active').length;

    const todayStr = new Date().toISOString().split('T')[0];
    const todayOrders = orders.filter(o => o.delivery_date === todayStr || (o.created_at && o.created_at.startsWith(todayStr)));
    const todayDelivered = todayOrders.filter(o => o.status === 'delivered').length;
    const todayFailed = todayOrders.filter(o => o.status === 'failed').length;
    const todayAssigned = todayOrders.filter(o => o.status === 'assigned').length;
    const todayOutForDelivery = todayOrders.filter(o => o.status === 'out_for_delivery').length;
    const todayRescheduled = todayOrders.filter(o => o.customer_response_status === 'reschedule_requested').length;
    const todayCancelled = todayOrders.filter(o => o.status === 'cancelled').length;
    // null = nothing to measure yet; the UI shows a dash instead of a fake 100%.
    const successRateToday = todayDelivered + todayFailed > 0 ? Math.round((todayDelivered / (todayDelivered + todayFailed)) * 100) : null;
    const deliverySuccessRate = deliveredOrders + failedOrders > 0 ? Math.round((deliveredOrders / (deliveredOrders + failedOrders)) * 100) : null;

    // COD that can still be collected: delivered + anything still in flight.
    // Cancelled and failed orders can never be collected, so they stay out.
    const COLLECTABLE = new Set(['delivered', 'pending', 'assigned', 'picked_up', 'in_transit', 'out_for_delivery']);
    const collectableCodAmount = orders
      .filter(o => COLLECTABLE.has(o.status))
      .reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);

    // Same figures scoped to the current month, which is what the dashboard
    // headline claims ("تحصيلات الشهر").
    const monthKey = new Date().toISOString().slice(0, 7);
    const monthOrders = orders.filter(o =>
      (o.created_at || '').startsWith(monthKey) || (o.delivery_date || '').startsWith(monthKey));
    const monthCodTarget = monthOrders
      .filter(o => COLLECTABLE.has(o.status))
      .reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);
    const monthCodCollected = monthOrders
      .filter(o => o.status === 'delivered')
      .reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);

    const customerConfirmedCount = orders.filter(o => o.customer_response_status === 'confirmed').length;
    const customerPendingCount = orders.filter(o => o.customer_response_status === 'pending').length;
    const customerRescheduledCount = orders.filter(o => o.customer_response_status === 'reschedule_requested').length;
    const customerCancelledCount = orders.filter(o => o.customer_response_status === 'cancelled').length;
    const confirmationRate = totalOrders > 0 ? Math.round((customerConfirmedCount / totalOrders) * 100) : 0;

    const courierPerformance = couriers.map(c => {
      const cOrders = orders.filter(o => o.courier_id === c.id);
      const cDelivered = cOrders.filter(o => o.status === 'delivered').length;
      const cFailed = cOrders.filter(o => o.status === 'failed').length;
      const cCod = cOrders.filter(o => o.status === 'delivered').reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);
      const successRate = cDelivered + cFailed > 0 ? Math.round((cDelivered / (cDelivered + cFailed)) * 100) : null;
      return {
        id: c.id,
        name: c.full_name,
        employeeId: c.employee_id,
        phone: c.phone,
        area: c.area,
        status: c.status,
        assignedOrders: cOrders.length,
        assignedCount: cOrders.length,
        deliveredOrders: cDelivered,
        deliveredCount: cDelivered,
        failedOrders: cFailed,
        failedCount: cFailed,
        successRate,
        totalCod: cCod,
        collectedCod: cCod,
      };
    });

    const merchantPerformance = merchants.map(m => {
      const mOrders = orders.filter(o => o.merchant_id === m.id);
      const mDelivered = mOrders.filter(o => o.status === 'delivered').length;
      const mCod = mOrders.filter(o => o.status === 'delivered').reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);
      const successRate = mOrders.length > 0 ? Math.round((mDelivered / mOrders.length) * 100) : 0;
      return {
        id: m.id,
        name: m.store_name || m.owner_name || m.brand_name || 'متجر',
        phone: m.phone,
        totalOrders: mOrders.length,
        deliveredOrders: mDelivered,
        totalCod: mCod,
        successRate,
      };
    });

    return {
      totalOrders,
      pendingOrders,
      assignedOrders,
      outForDeliveryOrders,
      deliveredOrders,
      failedOrders,
      cancelledOrders,
      totalCodAmount,
      collectableCodAmount,
      monthCodTarget,
      monthCodCollected,
      monthOrdersCount: monthOrders.length,
      deliveredCodAmount: totalCodDelivered,
      totalCodDelivered,
      deliverySuccessRate,
      activeCouriers,
      totalCouriers: couriers.length,
      activeMerchants,
      totalMerchants: merchants.length,
      outstandingCollections: colTotal.totalOutstanding,
      outstandingCourierCollections: colTotal.totalOutstanding,
      couriersWithDebtCount: colTotal.couriersWithDebtCount,
      couriersWithOutstandingCount: colTotal.couriersWithDebtCount,
      todayOverview: {
        total: todayOrders.length,
        totalScheduledToday: todayOrders.length,
        delivered: todayDelivered,
        deliveredToday: todayDelivered,
        failed: todayFailed,
        failedToday: todayFailed,
        assigned: todayAssigned,
        outForDelivery: todayOutForDelivery,
        outForDeliveryToday: todayOutForDelivery,
        rescheduled: todayRescheduled,
        rescheduledToday: todayRescheduled,
        confirmed: todayOrders.filter(o => o.customer_response_status === 'confirmed').length,
        confirmedToday: todayOrders.filter(o => o.customer_response_status === 'confirmed').length,
        cancelled: todayCancelled,
        successRateToday,
      },
      customerConfirmationOverview: {
        confirmed: customerConfirmedCount,
        pending: customerPendingCount,
        rescheduled: customerRescheduledCount,
        cancelled: customerCancelledCount,
        confirmationRate,
      },
      confirmationMetrics: {
        confirmed: customerConfirmedCount,
        pending: customerPendingCount,
        reschedule_requested: customerRescheduledCount,
        rescheduled: customerRescheduledCount,
        cancelled: customerCancelledCount,
        confirmationRate,
      },
      totalReturns: returns.length,
      activeReturns: returns.filter(r => r.status === 'created' || r.status === 'with_courier').length,
      returnsTotal: returns.length,
      returnsCreated: returns.filter(r => r.status === 'created').length,
      returnsWithCourier: returns.filter(r => r.status === 'with_courier').length,
      returnsCompleted: returns.filter(r => r.status === 'returned').length,
      courierPerformance,
      merchantPerformance,
      recentActivity: recentEvents,
    };
  },

  async getCourierMetrics(companyId: string, courierId: string) {
    const orders = await this.getOrders(companyId, courierId);
    const summary = await this.getCourierCollectionSummary(companyId, courierId);

    const totalAssigned = orders.length;
    const delivered = orders.filter(o => o.status === 'delivered').length;
    const failed = orders.filter(o => o.status === 'failed').length;
    const outForDelivery = orders.filter(o => o.status === 'out_for_delivery').length;
    const pending = orders.filter(o => o.status === 'pending' || o.status === 'assigned').length;

    const todayStr = new Date().toISOString().split('T')[0];
    const todayOrders = orders.filter(o => o.delivery_date === todayStr || (o.created_at && o.created_at.startsWith(todayStr)));
    const todayDelivered = todayOrders.filter(o => o.status === 'delivered').length;
    const todayFailed = todayOrders.filter(o => o.status === 'failed').length;
    const todayOutForDelivery = todayOrders.filter(o => o.status === 'out_for_delivery').length;
    const todayRescheduled = todayOrders.filter(o => o.customer_response_status === 'reschedule_requested').length;
    const todayConfirmed = todayOrders.filter(o => o.customer_response_status === 'confirmed').length;
    const todayWaiting = todayOrders.filter(o => o.customer_response_status === 'pending').length;
    const todayCancelled = todayOrders.filter(o => o.status === 'cancelled').length;

    const totalCodToCollect = orders
      .filter(o => o.status === 'assigned' || o.status === 'out_for_delivery')
      .reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);
    const totalCodDelivered = deliveredOrders => deliveredOrders.reduce((sum: number, o: any) => sum + (Number(o.cod_amount) || 0), 0);
    const totalCodDeliveredVal = orders
      .filter(o => o.status === 'delivered')
      .reduce((sum, o) => sum + (Number(o.cod_amount) || 0), 0);

    const deliverySuccessRate = delivered + failed > 0 ? Math.round((delivered / (delivered + failed)) * 100) : 100;

    return {
      totalAssigned,
      delivered,
      failed,
      outForDelivery,
      pending,
      deliverySuccessRate,
      todayTotal: todayOrders.length,
      todayConfirmed,
      todayWaiting,
      todayRescheduled,
      todayOutForDelivery,
      todayDelivered,
      todayFailed,
      todayCancelled,
      totalCodToCollect,
      totalCodDelivered: totalCodDeliveredVal,
      totalCodCollected: summary?.total_delivered_cod || totalCodDeliveredVal,
      totalSettled: summary?.total_settled_amount || 0,
      outstandingCashBalance: summary?.current_outstanding_balance || 0,
      outstandingCash: summary?.current_outstanding_balance || 0,
    };
  },

  // ============================================================================
  // BULK SHIPMENTS & EXCEL IMPORT METHODS (SUPABASE DB)
  // ============================================================================

  async getImportBatches(companyId: string, filters?: { merchant_id?: string; status?: string }): Promise<any[]> {
    try {
      let query = supabase
        .from('shipment_import_batches')
        .select(`
          *,
          merchant:merchants(*)
        `)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (filters?.merchant_id && filters.merchant_id !== 'all') {
        query = query.eq('merchant_id', filters.merchant_id);
      }
      if (filters?.status && filters.status !== 'all') {
        query = query.eq('status', filters.status);
      }

      const { data, error } = await query;
      if (error) {
        console.warn('Supabase getImportBatches error, fallback to demo store:', error.message);
        return demoDb.getImportBatches(companyId, filters);
      }
      return data || [];
    } catch (e) {
      console.warn('Exception in getImportBatches:', e);
      return demoDb.getImportBatches(companyId, filters);
    }
  },

  async getImportBatchById(companyId: string, batchId: string): Promise<any | null> {
    try {
      const { data: batch, error: bErr } = await supabase
        .from('shipment_import_batches')
        .select(`
          *,
          merchant:merchants(*)
        `)
        .eq('id', batchId)
        .eq('company_id', companyId)
        .maybeSingle();

      if (bErr || !batch) {
        return demoDb.getImportBatchById(companyId, batchId);
      }

      const { data: rows } = await supabase
        .from('shipment_import_rows')
        .select('*')
        .eq('batch_id', batchId)
        .eq('company_id', companyId)
        .order('row_index', { ascending: true });

      return {
        ...batch,
        rows: rows || [],
      };
    } catch (e) {
      return demoDb.getImportBatchById(companyId, batchId);
    }
  },

  async createImportBatch(companyId: string, data: any): Promise<any> {
    const { data: sessData } = await supabase.auth.getSession();
    const token = sessData?.session?.access_token;
    if (!token) {
      // No session at all: the app is running in local demo mode.
      return demoDb.createImportBatch(companyId, data);
    }
    // With a real session the backend is the only writer. A failure must reach
    // the user instead of silently "succeeding" against the in-memory demo DB.
    const { ok, data: json, error } = await safeFetchJson<any>('/api/admin/import/create-batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });
    if (ok && json?.success && json.batch) return json.batch;
    throw new Error(json?.error || error || 'تعذر حفظ دفعة الشحنات على السيرفر');
  },

  async updateImportRow(companyId: string, rowId: string, updates: any): Promise<any> {
    try {
      const { data, error } = await supabase
        .from('shipment_import_rows')
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', rowId)
        .eq('company_id', companyId)
        .select()
        .single();

      if (!error && data) return data;
    } catch (e) {
      console.warn('Supabase updateImportRow fallback:', e);
    }
    return demoDb.updateImportRow(companyId, rowId, updates);
  },

  async deleteImportRow(companyId: string, rowId: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('shipment_import_rows')
        .delete()
        .eq('id', rowId)
        .eq('company_id', companyId);

      if (!error) return true;
    } catch (e) {
      console.warn('Supabase deleteImportRow fallback:', e);
    }
    return demoDb.deleteImportRow(companyId, rowId);
  },

  async approveAndImportBatch(companyId: string, batchId: string, options?: any): Promise<any> {
    const { data: sessData } = await supabase.auth.getSession();
    const token = sessData?.session?.access_token;
    if (!token) {
      return demoDb.approveAndImportBatch(companyId, batchId, options);
    }
    const { ok, data: json, error } = await safeFetchJson<any>(`/api/admin/import/batch/${batchId}/approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(options || {}),
    });
    if (ok && json?.success) {
      notifyOrderUpdated();
      return json;
    }
    throw new Error(json?.error || error || 'تعذر اعتماد الدفعة وتحويلها لشحنات');
  },

  async rejectImportBatch(companyId: string, batchId: string, reason?: string): Promise<any> {
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (token && typeof window !== 'undefined') {
        const { ok, data: json } = await safeFetchJson<any>(`/api/admin/import/batch/${batchId}/reject`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({ reason }),
        });

        if (ok && json?.success) {
          return json.batch;
        }
      }
    } catch (e) {
      console.warn('Backend API reject-batch attempt fell back:', e);
    }

    return demoDb.rejectImportBatch(companyId, batchId, reason);
  },

  async autoAssignBatchOrders(companyId: string, batchId: string): Promise<number> {
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (token && typeof window !== 'undefined') {
        const { ok, data: json } = await safeFetchJson<any>(`/api/admin/import/batch/${batchId}/auto-assign`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
        });

        if (ok && json?.success) {
          notifyOrderUpdated();
          return json.assignedCount || 0;
        }
      }
    } catch (e) {
      console.warn('Backend API auto-assign attempt fell back:', e);
    }

    return demoDb.autoAssignBatchOrders(companyId, batchId);
  },

  async getMerchantImportMapping(companyId: string, merchantId: string): Promise<any | null> {
    try {
      const { data, error } = await supabase
        .from('merchant_import_mappings')
        .select('*')
        .eq('company_id', companyId)
        .eq('merchant_id', merchantId)
        .maybeSingle();

      if (!error && data) return data;
    } catch (e) {
      console.warn('Supabase getMerchantImportMapping fallback:', e);
    }
    return demoDb.getMerchantImportMapping(companyId, merchantId);
  },

  async saveMerchantImportMapping(companyId: string, merchantId: string, mapping: Record<string, string>): Promise<any> {
    try {
      const { data, error } = await supabase
        .from('merchant_import_mappings')
        .upsert({
          company_id: companyId,
          merchant_id: merchantId,
          mapping_name: 'النموذج الافتراضي',
          column_mapping: mapping,
          is_default: true,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'company_id,merchant_id,mapping_name' })
        .select()
        .single();

      if (!error && data) return data;
    } catch (e) {
      console.warn('Supabase saveMerchantImportMapping fallback:', e);
    }
    return demoDb.saveMerchantImportMapping(companyId, merchantId, mapping);
  },

  async getImportMetrics(companyId: string): Promise<any> {
    return demoDb.getImportMetrics(companyId);
  },
};

// =========================================================================
// ROUTING DB LAYER: STRICTLY SEPARATES DEMO VS PRODUCTION SESSIONS
// =========================================================================
export const db = {
  // Companies
  getCompanies: () => (currentSessionMode === 'demo' ? demoDb.getCompanies() : supabaseDb.getCompanies()),
  getCompanyById: (id: string) => (isDemoScope(id) ? demoDb.getCompanyById(id) : supabaseDb.getCompanyById(id)),
  createCompany: (data: any) => (currentSessionMode === 'demo' ? demoDb.createCompany(data) : supabaseDb.createCompany(data)),
  updateCompany: (id: string, updates: any) => (isDemoScope(id) ? demoDb.updateCompany(id, updates) : supabaseDb.updateCompany(id, updates)),
  updateCompanyProfile: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.updateCompanyProfile(companyId, data) : supabaseDb.updateCompanyProfile(companyId, data)),

  // Profiles
  getProfiles: (companyId?: string) => (isDemoScope(companyId) ? demoDb.getProfiles(companyId) : supabaseDb.getProfiles(companyId)),
  getProfileById: (id: string) => (isDemoScope(id) || id?.startsWith('demo-') ? demoDb.getProfileById(id) : supabaseDb.getProfileById(id)),
  getProfileByAuthUserId: (authUserId: string) => (currentSessionMode === 'demo' || authUserId?.startsWith('demo-') ? demoDb.getProfileByAuthUserId(authUserId) : supabaseDb.getProfileByAuthUserId(authUserId)),
  createProfile: (data: any) => (isDemoScope(data.company_id) ? demoDb.createProfile(data) : supabaseDb.createProfile(data)),
  updateProfile: (id: string, updates: any) => (id?.startsWith('demo-') || currentSessionMode === 'demo' ? demoDb.updateProfile(id, updates) : supabaseDb.updateProfile(id, updates)),
  updateAdminProfile: (companyId: string, profileId: string, data: any) => (isDemoScope(companyId) ? demoDb.updateAdminProfile(companyId, profileId, data) : supabaseDb.updateAdminProfile(companyId, profileId, data)),

  // Couriers
  getCouriers: (companyId: string) => (isDemoScope(companyId) ? demoDb.getCouriers(companyId) : supabaseDb.getCouriers(companyId)),
  getCourierById: (companyId: string, id: string) => (isDemoScope(companyId) || id?.startsWith('demo-') ? demoDb.getCourierById(companyId, id) : supabaseDb.getCourierById(companyId, id)),
  getCourierByEmployeeId: (employeeId: string) => (currentSessionMode === 'demo' ? demoDb.getCourierByEmployeeId(employeeId) : supabaseDb.getCourierByEmployeeId(employeeId)),
  getCouriersByEmployeeId: (employeeId: string, companyId?: string) => (currentSessionMode === 'demo' ? Promise.resolve([] as Courier[]) : supabaseDb.getCouriersByEmployeeId(employeeId, companyId)),
  verifyCourierPassword: (courier: Courier, enteredPassword?: string) => supabaseDb.verifyCourierPassword(courier, enteredPassword),
  createCourier: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.createCourier(companyId, data) : supabaseDb.createCourier(companyId, data)),
  updateCourier: (companyId: string, id: string, data: any) => (isDemoScope(companyId) ? demoDb.updateCourier(companyId, id, data) : supabaseDb.updateCourier(companyId, id, data)),
  deleteCourier: (companyId: string, id: string) => (isDemoScope(companyId) ? demoDb.deleteCourier(companyId, id) : supabaseDb.deleteCourier(companyId, id)),
  updateCourierSelfProfile: (companyId: string, courierId: string, data: any) => (isDemoScope(companyId) ? demoDb.updateCourierSelfProfile(companyId, courierId, data) : supabaseDb.updateCourierSelfProfile(companyId, courierId, data)),

  // Merchants
  getMerchants: (companyId: string) => (isDemoScope(companyId) ? demoDb.getMerchants(companyId) : supabaseDb.getMerchants(companyId)),
  getMerchantById: (companyId: string, id: string) => (isDemoScope(companyId) || id?.startsWith('demo-') ? demoDb.getMerchantById(companyId, id) : supabaseDb.getMerchantById(companyId, id)),
  createMerchant: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.createMerchant(companyId, data) : supabaseDb.createMerchant(companyId, data)),
  updateMerchant: (companyId: string, id: string, data: any) => (isDemoScope(companyId) ? demoDb.updateMerchant(companyId, id, data) : supabaseDb.updateMerchant(companyId, id, data)),
  deleteMerchant: (companyId: string, id: string) => (isDemoScope(companyId) ? demoDb.deleteMerchant(companyId, id) : supabaseDb.deleteMerchant(companyId, id)),

  // Orders
  getNextOrderNumber: (companyId: string) => (isDemoScope(companyId) ? demoDb.getNextOrderNumber(companyId) : supabaseDb.getNextOrderNumber(companyId)),
  getOrders: (companyId: string, courierId?: string | null, merchantId?: string | null) => (isDemoScope(companyId) ? demoDb.getOrders(companyId, courierId, merchantId) : supabaseDb.getOrders(companyId, courierId, merchantId)),
  getOrderById: (companyId: string, id: string) => (isDemoScope(companyId) || id?.startsWith('demo-') ? demoDb.getOrderById(companyId, id) : supabaseDb.getOrderById(companyId, id)),
  getOrderByToken: async (token: string) => {
    const demo = await demoDb.getOrderByToken(token);
    if (demo) return demo;
    if (currentSessionMode === 'demo') return null;
    return supabaseDb.getOrderByToken(token);
  },
  createOrder: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.createOrder(companyId, data) : supabaseDb.createOrder(companyId, data)),
  updateOrder: (companyId: string, id: string, data: any) => (isDemoScope(companyId) || id?.startsWith('demo-') ? demoDb.updateOrder(companyId, id, data) : supabaseDb.updateOrder(companyId, id, data)),
  updateOrderStatus: (companyId: string, orderId: string, status: any, details?: any) => (isDemoScope(companyId) || orderId?.startsWith('demo-') ? demoDb.updateOrderStatus(companyId, orderId, status, details) : supabaseDb.updateOrderStatus(companyId, orderId, status, details)),
  deleteOrder: (companyId: string, id: string) => (isDemoScope(companyId) || id?.startsWith('demo-') ? demoDb.deleteOrder(companyId, id) : supabaseDb.deleteOrder(companyId, id)),

  // Customer Actions
  recordCustomerLinkOpened: async (token: string) => {
    const demo = await demoDb.getOrderByToken(token);
    if (demo) return demoDb.recordCustomerLinkOpened(token);
    return supabaseDb.recordCustomerLinkOpened(token);
  },
  customerConfirmDelivery: async (token: string, note?: string) => {
    const demo = await demoDb.getOrderByToken(token);
    if (demo) return demoDb.customerConfirmDelivery(token, note);
    return supabaseDb.customerConfirmDelivery(token, note);
  },
  customerRescheduleDelivery: async (token: string, newDate: string, newFrom: string, newTo: string, note?: string) => {
    const demo = await demoDb.getOrderByToken(token);
    if (demo) return demoDb.customerRescheduleDelivery(token, newDate, newFrom, newTo, note);
    return supabaseDb.customerRescheduleDelivery(token, newDate, newFrom, newTo, note);
  },
  customerCancelDelivery: async (token: string) => {
    const demo = await demoDb.getOrderByToken(token);
    if (demo) return demoDb.customerCancelDelivery(token);
    return supabaseDb.customerCancelDelivery(token);
  },
  recordWhatsAppSent: (companyId: string, orderId: string, actor: any, actorName?: string) => (isDemoScope(companyId) ? demoDb.recordWhatsAppSent(companyId, orderId, actor, actorName) : supabaseDb.recordWhatsAppSent(companyId, orderId, actor, actorName)),

  // Order Events & Audit
  getOrderEvents: (orderId: string) => (currentSessionMode === 'demo' || orderId?.startsWith('demo-') ? demoDb.getOrderEvents(orderId) : supabaseDb.getOrderEvents(orderId)),
  getAllOrderEvents: (companyId: string, options?: any) => (isDemoScope(companyId) ? demoDb.getAllOrderEvents(companyId, options) : supabaseDb.getAllOrderEvents(companyId, options)),
  getOrderActivityLogs: (companyId: string, filters?: any) => (isDemoScope(companyId) ? demoDb.getOrderActivityLogs(companyId, filters) : supabaseDb.getOrderActivityLogs(companyId, filters)),
  addOrderEvent: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.addOrderEvent(companyId, data) : supabaseDb.addOrderEvent(companyId, data)),

  // Returns
  getNextReturnNumber: (companyId: string) => (isDemoScope(companyId) ? demoDb.getNextReturnNumber(companyId) : supabaseDb.getNextReturnNumber(companyId)),
  getReturns: (companyId: string, courierId?: any, merchantId?: any) => (isDemoScope(companyId) ? demoDb.getReturns(companyId, courierId, merchantId) : supabaseDb.getReturns(companyId, courierId, merchantId)),
  getReturnById: (companyId: string, id: string) => (isDemoScope(companyId) || id?.startsWith('demo-') ? demoDb.getReturnById(companyId, id) : supabaseDb.getReturnById(companyId, id)),
  getReturnByOrderId: (companyId: string, orderId: string) => (isDemoScope(companyId) || orderId?.startsWith('demo-') ? demoDb.getReturnByOrderId(companyId, orderId) : supabaseDb.getReturnByOrderId(companyId, orderId)),
  createReturn: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.createReturn(companyId, data) : supabaseDb.createReturn(companyId, data)),
  updateReturn: (companyId: string, id: string, updates: any, actorContext?: any) => (isDemoScope(companyId) || id?.startsWith('demo-') ? demoDb.updateReturn(companyId, id, updates, actorContext) : supabaseDb.updateReturn(companyId, id, updates, actorContext)),
  updateReturnStatus: (companyId: string, returnId: string, targetStatus: any, actorContext?: any) => (isDemoScope(companyId) || returnId?.startsWith('demo-') ? demoDb.updateReturnStatus(companyId, returnId, targetStatus, actorContext) : supabaseDb.updateReturnStatus(companyId, returnId, targetStatus, actorContext)),
  getReturnMetrics: (companyId: string, courierId?: any, merchantId?: any) => (isDemoScope(companyId) ? demoDb.getReturnMetrics(companyId, courierId, merchantId) : supabaseDb.getReturnMetrics(companyId, courierId, merchantId)),

  // Notifications
  getNotifications: (companyId: string, filter?: any) => (isDemoScope(companyId) ? demoDb.getNotifications(companyId, filter) : supabaseDb.getNotifications(companyId, filter)),
  addNotification: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.addNotification(companyId, data) : supabaseDb.addNotification(companyId, data)),
  markNotificationAsRead: (companyId: string, notifId: string) => (isDemoScope(companyId) || notifId?.startsWith('demo-') ? demoDb.markNotificationAsRead(companyId, notifId) : supabaseDb.markNotificationAsRead(companyId, notifId)),
  markAllNotificationsAsRead: (companyId: string, filter?: any) => (isDemoScope(companyId) ? demoDb.markAllNotificationsAsRead(companyId, filter) : supabaseDb.markAllNotificationsAsRead(companyId, filter)),

  // Delivery Slots
  getDeliverySlots: (companyId: string) => (isDemoScope(companyId) ? demoDb.getDeliverySlots(companyId) : supabaseDb.getDeliverySlots(companyId)),
  saveDeliverySlots: (companyId: string, slots: any) => (isDemoScope(companyId) ? demoDb.saveDeliverySlots(companyId, slots) : supabaseDb.saveDeliverySlots(companyId, slots)),
  updateDeliverySlots: (companyId: string, slots: any) => (isDemoScope(companyId) ? demoDb.updateDeliverySlots(companyId, slots) : supabaseDb.updateDeliverySlots(companyId, slots)),
  addDeliverySlot: (companyId: string, slotData: any) => (isDemoScope(companyId) ? demoDb.addDeliverySlot(companyId, slotData) : supabaseDb.addDeliverySlot(companyId, slotData)),
  updateDeliverySlot: (companyId: string, slotId: string, updates: any) => (isDemoScope(companyId) ? demoDb.updateDeliverySlot(companyId, slotId, updates) : supabaseDb.updateDeliverySlot(companyId, slotId, updates)),
  toggleDeliverySlot: (companyId: string, slotId: string) => (isDemoScope(companyId) ? demoDb.toggleDeliverySlot(companyId, slotId) : supabaseDb.toggleDeliverySlot(companyId, slotId)),
  deleteDeliverySlot: (companyId: string, slotId: string) => (isDemoScope(companyId) ? demoDb.deleteDeliverySlot(companyId, slotId) : supabaseDb.deleteDeliverySlot(companyId, slotId)),

  // Shipping Pricing
  getCompanyShippingPricing: (companyId: string) => (isDemoScope(companyId) ? demoDb.getCompanyShippingPricing(companyId) : supabaseDb.getCompanyShippingPricing(companyId)),
  saveCompanyShippingPricing: (companyId: string, pricing: any) => (isDemoScope(companyId) ? demoDb.saveCompanyShippingPricing(companyId, pricing) : supabaseDb.saveCompanyShippingPricing(companyId, pricing)),

  // Settlements
  getSettlements: (companyId: string, courierId?: string) => (isDemoScope(companyId) ? demoDb.getSettlements(companyId, courierId) : supabaseDb.getSettlements(companyId, courierId)),
  getSettlementById: (companyId: string, id: string) => (isDemoScope(companyId) || id?.startsWith('demo-') ? demoDb.getSettlementById(companyId, id) : supabaseDb.getSettlementById(companyId, id)),
  getNextSettlementNumber: (companyId: string) => (isDemoScope(companyId) ? demoDb.getNextSettlementNumber(companyId) : supabaseDb.getNextSettlementNumber(companyId)),
  getCourierCollectionSummary: (companyId: string, courierId: string) => (isDemoScope(companyId) ? demoDb.getCourierCollectionSummary(companyId, courierId) : supabaseDb.getCourierCollectionSummary(companyId, courierId)),
  getAllCouriersCollections: (companyId: string) => (isDemoScope(companyId) ? demoDb.getAllCouriersCollections(companyId) : supabaseDb.getAllCouriersCollections(companyId)),
  getOutstandingCollectionsTotal: (companyId: string) => (isDemoScope(companyId) ? demoDb.getOutstandingCollectionsTotal(companyId) : supabaseDb.getOutstandingCollectionsTotal(companyId)),
  createSettlement: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.createSettlement(companyId, data) : supabaseDb.createSettlement(companyId, data)),

  // Merchant Transactions & Settlements
  getMerchantTransactions: (companyId: string, merchantId?: string) => (isDemoScope(companyId) ? demoDb.getMerchantTransactions(companyId, merchantId) : supabaseDb.getMerchantTransactions(companyId, merchantId)),
  addMerchantTransaction: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.addMerchantTransaction(companyId, data) : supabaseDb.addMerchantTransaction(companyId, data)),
  getMerchantSettlements: (companyId: string, merchantId?: string) => (isDemoScope(companyId) ? demoDb.getMerchantSettlements(companyId, merchantId) : supabaseDb.getMerchantSettlements(companyId, merchantId)),
  getNextMerchantSettlementNumber: (companyId: string) => (isDemoScope(companyId) ? demoDb.getNextMerchantSettlementNumber(companyId) : supabaseDb.getNextMerchantSettlementNumber(companyId)),
  createMerchantSettlement: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.createMerchantSettlement(companyId, data) : supabaseDb.createMerchantSettlement(companyId, data)),
  getMerchantFinancialSummary: (companyId: string, merchantId: string) => (isDemoScope(companyId) ? demoDb.getMerchantFinancialSummary(companyId, merchantId) : supabaseDb.getMerchantFinancialSummary(companyId, merchantId)),
  getAllMerchantsFinancialSummaries: (companyId: string) => (isDemoScope(companyId) ? demoDb.getAllMerchantsFinancialSummaries(companyId) : supabaseDb.getAllMerchantsFinancialSummaries(companyId)),

  // Smart Bulk Shipments & Excel Import
  getImportBatches: (companyId: string, filters?: any) => (isDemoScope(companyId) ? demoDb.getImportBatches(companyId, filters) : supabaseDb.getImportBatches(companyId, filters)),
  getImportBatchById: (companyId: string, batchId: string) => (isDemoScope(companyId) || batchId?.startsWith('demo-') ? demoDb.getImportBatchById(companyId, batchId) : supabaseDb.getImportBatchById(companyId, batchId)),
  createImportBatch: (companyId: string, data: any) => (isDemoScope(companyId) ? demoDb.createImportBatch(companyId, data) : supabaseDb.createImportBatch(companyId, data)),
  updateImportRow: (companyId: string, rowId: string, updates: any) => (isDemoScope(companyId) || rowId?.startsWith('demo-') ? demoDb.updateImportRow(companyId, rowId, updates) : supabaseDb.updateImportRow(companyId, rowId, updates)),
  deleteImportRow: (companyId: string, rowId: string) => (isDemoScope(companyId) || rowId?.startsWith('demo-') ? demoDb.deleteImportRow(companyId, rowId) : supabaseDb.deleteImportRow(companyId, rowId)),
  approveAndImportBatch: (companyId: string, batchId: string, options?: any) => (isDemoScope(companyId) || batchId?.startsWith('demo-') ? demoDb.approveAndImportBatch(companyId, batchId, options) : supabaseDb.approveAndImportBatch(companyId, batchId, options)),
  rejectImportBatch: (companyId: string, batchId: string, reason?: string) => (isDemoScope(companyId) || batchId?.startsWith('demo-') ? demoDb.rejectImportBatch(companyId, batchId, reason) : supabaseDb.rejectImportBatch(companyId, batchId, reason)),
  autoAssignBatchOrders: (companyId: string, batchId: string) => (isDemoScope(companyId) || batchId?.startsWith('demo-') ? demoDb.autoAssignBatchOrders(companyId, batchId) : supabaseDb.autoAssignBatchOrders(companyId, batchId)),
  getMerchantImportMapping: (companyId: string, merchantId: string) => (isDemoScope(companyId) ? demoDb.getMerchantImportMapping(companyId, merchantId) : supabaseDb.getMerchantImportMapping(companyId, merchantId)),
  saveMerchantImportMapping: (companyId: string, merchantId: string, mapping: any) => (isDemoScope(companyId) ? demoDb.saveMerchantImportMapping(companyId, merchantId, mapping) : supabaseDb.saveMerchantImportMapping(companyId, merchantId, mapping)),
  getImportMetrics: (companyId: string) => (isDemoScope(companyId) ? demoDb.getImportMetrics(companyId) : supabaseDb.getImportMetrics(companyId)),

  // Metrics
  getAdminMetrics: (companyId: string) => (isDemoScope(companyId) ? demoDb.getAdminMetrics(companyId) : supabaseDb.getAdminMetrics(companyId)),
  getCourierMetrics: (companyId: string, courierId: string) => (isDemoScope(companyId) ? demoDb.getCourierMetrics(companyId, courierId) : supabaseDb.getCourierMetrics(companyId, courierId)),
};
