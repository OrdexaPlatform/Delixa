import express from 'express';
import { importOutcome } from '../src/lib/importOutcome.mjs';
import { cycleStart, effectiveLimit, limitState, limitMessageAr, effectiveHeadcountLimit, headcountMessageAr } from '../src/lib/planLimits.mjs';
import { subscriptionWarning } from '../src/lib/subscriptionWarning.mjs';
import { freeUntil, walletState, applyCharge, applyTopUp, ledgerBalance, MIN_TOPUP } from '../src/lib/wallet.mjs';
import { pricingState, packageCycleStart, effectiveMode, pricingBlockMessageAr, nextMonthStart, PACKAGES, packageByCode } from '../src/lib/pricing.mjs';
import { buildCompanyExport, companyExportFilename } from '../src/lib/companyExport.mjs';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { setupSuperAdminRoutes } from './superAdminRoutes';
import { hashPassword, verifyCourierPassword, normalizeEmployeeId } from './crypto';
import { sendPushForNotification, pushServiceStatus, sendSuperAdminPush } from './push';

dotenv.config();

function normalizeUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (!trimmed.includes('.') && !trimmed.includes('/')) {
    return `https://${trimmed}.supabase.co`;
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch (_) {
    return '';
  }
  return '';
}

export function createExpressApp(): express.Express {
  const app = express();

  // Basic CORS & Pre-flight
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    if (req.method === 'OPTIONS') {
      return res.status(200).json({ status: 'ok' });
    }
    next();
  });

  app.use(express.json());

  // Safe Request Logger (never logs passwords or tokens)
  app.use('/api', (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      console.log(`[API] ${req.method} ${req.originalUrl || req.url} -> ${res.statusCode} (${duration}ms)`);
    });
    next();
  });

  const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const supabaseUrl = normalizeUrl(rawUrl);
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';

  // ---------------------------------------------------------------------------
  // Subscription lock (Rabeea, 2026-12-30): a company whose paid period ended
  // keeps full read/export access, but every write is refused until a super
  // admin approves its payment request.
  // ---------------------------------------------------------------------------
  const SUBSCRIPTION_LOCK_EXEMPT = [
    '/api/company/payment-request',
    '/api/company/payment-info',
    '/api/courier/login',
    '/api/courier/resolve-token',
  ];
  app.use('/api', async (req, res, next) => {
    try {
      if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
      const path = (req.originalUrl || req.url || '').split('?')[0];
      if (
        path.startsWith('/api/super-admin') ||
        path.startsWith('/api/auth') ||
        path.startsWith('/api/health') ||
        SUBSCRIPTION_LOCK_EXEMPT.some((p) => path.startsWith(p))
      ) {
        return next();
      }
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) return next();

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return next();

      const db = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: profile } = await db
        .from('profiles')
        .select('company_id')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();
      if (!profile?.company_id) return next();

      const { data: company } = await db
        .from('companies')
        .select('status, subscription_end_date')
        .eq('id', profile.company_id)
        .maybeSingle();
      if (!company) return next();
      // A suspended company has its own screen; only the unpaid period locks writes.
      if (company.status === 'suspended' || company.status === 'disabled') return next();

      const end = company.subscription_end_date ? new Date(company.subscription_end_date) : null;
      if (end) end.setHours(23, 59, 59, 999);
      if (end && end.getTime() < Date.now()) {
        return res.status(403).json({
          success: false,
          code: 'SUBSCRIPTION_LOCKED',
          error: 'الحساب للعرض فقط لحد تأكيد الدفع — مش هينفع تعمل عمليات تشغيل دلوقتي.',
        });
      }
      return next();
    } catch (e) {
      console.warn('[API] subscription lock check skipped:', (e as any)?.message || e);
      return next();
    }
  });

  // 1. Health check endpoint
  
const requirePermission = (permission: string) => {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }
      const callerClient = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: userData, error: userError } = await callerClient.auth.getUser(token);
      
      if (userError || !userData?.user) {
        return res.status(401).json({ success: false, error: 'جلسة منتهية' });
      }

      // Read the profile with the service role: the token is already verified
      // above, and the caller client would run the query as anon, which the
      // tenant-isolation policies no longer allow.
      const profileClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: profile } = await profileClient.from('profiles').select('*').eq('auth_user_id', userData.user.id).maybeSingle();
      
      if (!profile) {
         return res.status(401).json({ success: false, error: 'حساب غير صالح' });
      }

      // Allow super admin or company owner
      if (profile.role === 'super_admin' || (profile.role === 'admin' && profile.is_owner !== false)) {
        (req as any).userProfile = profile;
        return next();
      }

      // Check specific permission
      if (profile.role === 'admin') {
         const perms = profile.permissions || [];
         if (perms.includes(permission)) {
           (req as any).userProfile = profile;
           return next();
         } else {
           return res.status(403).json({ success: false, error: 'عفواً، لا تملك الصلاحية للقيام بهذه العملية' });
         }
      }

      return res.status(403).json({ success: false, error: 'عفواً، لا تملك الصلاحية' });
    } catch(e) {
       return res.status(500).json({ success: false, error: 'خطأ داخلي' });
    }
  };
};

  
  
  app.post('/api/auth/employee-login', async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ success: false, error: 'اسم المستخدم وكلمة المرور مطلوبة' });
      }
      
      const adminAuthClient = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      
      const normalizedUsername = username.trim().toLowerCase();
      
      // Query profile by username directly
      const { data: profiles, error: profileError } = await adminAuthClient
        .from('profiles')
        .select('*')
        .eq('username', normalizedUsername)
        .eq('role', 'admin')
        .not('username', 'is', null);
        
      if (profileError) {
        console.error('Error finding profile by username:', profileError);
        return res.status(500).json({ success: false, error: 'حدث خطأ أثناء تسجيل الدخول' });
      }
      
      if (!profiles || profiles.length === 0) {
        // Fallback: Check if it's an email (owner login)
        if (normalizedUsername.includes('@')) {
           const { data: authData, error: authError } = await adminAuthClient.auth.signInWithPassword({
             email: normalizedUsername,
             password
           });
           
           if (authError || !authData.session) {
             return res.status(401).json({ success: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
           }
           
           return res.json({ success: true, session: authData.session });
        }
        return res.status(401).json({ success: false, error: 'المستخدم غير موجود' });
      }
      
      // If we found profiles with this username, try to log in to each one
      for (const profile of profiles) {
        if (profile.status === 'disabled') {
           continue; // Skip disabled profiles
        }
        
        // We need to find the user's email from Auth Admin
        const { data: userResp } = await adminAuthClient.auth.admin.getUserById(profile.auth_user_id);
        if (userResp?.user?.email) {
          // Attempt to login
          const { data: authData, error: authError } = await adminAuthClient.auth.signInWithPassword({
            email: userResp.user.email,
            password
          });
          
          if (!authError && authData.session) {
            return res.json({ success: true, session: authData.session });
          }
        }
      }
      
      // If all failed
      return res.status(401).json({ success: false, error: 'بيانات الدخول غير صحيحة أو الحساب معطل' });
      
    } catch (e: any) {
      console.error(e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });


  // ==========================================
  // EMPLOYEES MANAGEMENT
  // ==========================================
  app.post('/api/admin/create-employee', requirePermission('employees.create'), async (req: any, res) => {
    try {
      const { email, password, full_name, phone, role, permissions, company_id, username } = req.body;
      const callerProfile = req.userProfile;

      if (!company_id || company_id !== callerProfile.company_id) {
         return res.status(403).json({ success: false, error: 'لا يمكن إضافة موظف لشركة أخرى' });
      }

      if (!password) {
        return res.status(400).json({ success: false, error: 'كلمة المرور مطلوبة' });
      }

      // Create auth user using service role
      const adminAuthClient = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      
      const normalizedUsername = username.trim().toLowerCase();
      // Generate a valid email format for Supabase Auth using Hex encoding of the username
      const encodedUsername = Buffer.from(normalizedUsername).toString('hex');
      const actualEmail = email ? email.trim().toLowerCase() : `${company_id.substring(0,8)}_${encodedUsername}@employee.delixa.app`;


      const { data: authData, error: authError } = await adminAuthClient.auth.admin.createUser({
        email: actualEmail,
        password,
        email_confirm: true,
        user_metadata: { full_name, phone, company_id }
      });

      if (authError || !authData.user) {
        return res.status(400).json({ success: false, error: authError?.message || 'فشل إنشاء المستخدم في نظام المصادقة' });
      }

      // When auth user is created, a database trigger automatically creates a profile.
      // We need to fetch it to see if a dummy company was created.
      const { data: triggerProfile } = await adminAuthClient.from('profiles').select('company_id').eq('auth_user_id', authData.user.id).single();
      const dummyCompanyId = triggerProfile?.company_id;

      // Update the profile instead of insert, to prevent unique constraint violation
      const { data: profile, error: profileError } = await adminAuthClient.from('profiles').update({
        company_id,
        username: normalizedUsername,
        full_name,
        phone: phone || '',
        role: 'admin',
        is_owner: false,
        permissions: permissions || [],
        status: 'active'
      }).eq('auth_user_id', authData.user.id).select().single();

      // Cleanup dummy company if the trigger created one
      if (dummyCompanyId && dummyCompanyId !== company_id) {
         await adminAuthClient.from('companies').delete().eq('id', dummyCompanyId);
      }

      if (profileError) {
        // Rollback
        await adminAuthClient.auth.admin.deleteUser(authData.user.id);
        console.error("Profile creation error:", profileError); return res.status(400).json({ success: false, error: profileError.message || "فشل إنشاء ملف الموظف" });
      }

      return res.json({ success: true, employee: profile });

    } catch (e: any) {
      console.error(e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  app.put('/api/admin/update-employee/:id', requirePermission('employees.edit'), async (req: any, res) => {
    try {
      const { full_name, phone, status, permissions, username, email } = req.body;
      const callerProfile = req.userProfile;
      const employeeId = req.params.id;

      const adminAuthClient = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      // Verify employee belongs to same company
      const { data: emp } = await adminAuthClient.from('profiles').select('*').eq('id', employeeId).single();
      if (!emp || emp.company_id !== callerProfile.company_id) {
         return res.status(403).json({ success: false, error: 'الموظف غير موجود أو غير تابع لك' });
      }
      
      // Prevent editing owner
      if (emp.is_owner) {
         return res.status(403).json({ success: false, error: 'لا يمكن تعديل الحساب الرئيسي للشركة بهذه الطريقة' });
      }

      const updates: any = { updated_at: new Date().toISOString() };
      if (full_name !== undefined) updates.full_name = full_name;
      if (phone !== undefined) updates.phone = phone;
      if (status !== undefined && req.userProfile.permissions?.includes('employees.disable') || req.userProfile.is_owner) updates.status = status;
      if (permissions !== undefined && req.userProfile.permissions?.includes('employees.permissions') || req.userProfile.is_owner) updates.permissions = permissions;

      const { data: profile, error: profileError } = await adminAuthClient.from('profiles').update(updates).eq('id', employeeId).select().single();

      if (profileError) {
        return res.status(400).json({ success: false, error: profileError.message });
      }

      return res.json({ success: true, employee: profile });

    } catch (e: any) {
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  app.post('/api/admin/reset-employee-password/:id', requirePermission('employees.reset_password'), async (req: any, res) => {
    try {
      const { password } = req.body;
      const callerProfile = req.userProfile;
      const employeeId = req.params.id;

      if (!password) {
        return res.status(400).json({ success: false, error: 'كلمة المرور مطلوبة' });
      }

      const adminAuthClient = createClient(supabaseUrl, supabaseServiceKey, { auth: { autoRefreshToken: false, persistSession: false } });

      const { data: emp } = await adminAuthClient.from('profiles').select('*').eq('id', employeeId).single();
      if (!emp || emp.company_id !== callerProfile.company_id) {
         return res.status(403).json({ success: false, error: 'الموظف غير موجود أو غير تابع لك' });
      }
      
      if (emp.is_owner) {
         return res.status(403).json({ success: false, error: 'لا يمكن إعادة تعيين كلمة مرور الحساب الرئيسي' });
      }

      if (!emp.auth_user_id) {
        return res.status(400).json({ success: false, error: 'الموظف غير مرتبط بحساب مصادقة' });
      }

      const { error: authError } = await adminAuthClient.auth.admin.updateUserById(emp.auth_user_id, {
        password: password
      });

      if (authError) {
        return res.status(400).json({ success: false, error: authError.message });
      }

      return res.json({ success: true });

    } catch (e: any) {
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });
  
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'delixa-backend',
      timestamp: new Date().toISOString(),
    });
  });

  // POST /api/push/send -> sends a Web Push for one notification row.
  // Triggered by the Supabase trigger notify_push_webhook (see db push trigger).
  app.post('/api/push/send', async (req: any, res) => {
    try {
      if (!supabaseUrl || !supabaseServiceKey) {
        return res.status(500).json({ success: false, error: 'server not configured' });
      }
      const secret = process.env.PUSH_WEBHOOK_SECRET || '';
      if (secret && req.headers['x-push-secret'] !== secret) {
        return res.status(401).json({ success: false, error: 'unauthorized' });
      }
      const body = req.body || {};
      const record = body.record || body;
      const id = record.id || record.notification_id;
      let notification: any = record;
      if (id) {
        const dbClient = createClient(supabaseUrl, supabaseServiceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data } = await dbClient.from('notifications').select('*').eq('id', id).maybeSingle();
        if (!data) return res.status(404).json({ success: false, error: 'notification not found' });
        notification = data;
      }
      const result = await sendPushForNotification(supabaseUrl, supabaseServiceKey, notification);
      return res.json({ success: true, ...result });
    } catch (e: any) {
      console.error('[API] push send failed:', e?.message || e);
      return res.status(500).json({ success: false, error: e?.message || 'push failed' });
    }
  });

  app.get('/api/push/status', (_req, res) => {
    res.json({ success: true, ...pushServiceStatus() });
  });

  
  // ============================================================================
  // MANUAL PAYMENT REQUESTS (Rabeea, 2026-12-30)
  // Choosing a plan only files a payment request: the company stays locked out
  // of the dashboard until a super admin approves it. No grace period.
  // ============================================================================
  app.get('/api/company/payment-info', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }
      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const db = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: profile } = await db
        .from('profiles')
        .select('id, company_id, role')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();
      if (!profile?.company_id) {
        return res.status(404).json({ success: false, error: 'لا توجد شركة مرتبطة بالحساب' });
      }

      const [{ data: company }, { data: latest }] = await Promise.all([
        db.from('companies')
          .select('id, name, account_code, plan_code, plan_name, subscription_end_date, status')
          .eq('id', profile.company_id)
          .maybeSingle(),
        db.from('payment_requests')
          .select('id, plan_code, plan_name, amount, currency, payment_method, status, created_at, rejection_reason')
          .eq('company_id', profile.company_id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const { data: settings } = await db
        .from('platform_settings')
        .select('value')
        .eq('key', 'general')
        .maybeSingle();
      const settingsValue: any = settings?.value || {};

      return res.json({
        success: true,
        company: company || null,
        latest_request: latest || null,
        receiving_number: settingsValue.payment_receiving_number || null,
        support_phone: settingsValue.support_phone || null,
      });
    } catch (e: any) {
      console.error('[API] payment-info failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  // Company logo / cover image uploaded straight from the phone (Rabeea,
  // 2026-12-30): the settings form used to accept a URL only, which nobody can
  // fill from a phone. The image arrives as a data URL and is stored in the
  // company-assets bucket; the public URL is what gets saved on the company.
  app.post('/api/company/upload-asset', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }
      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const db = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: profile } = await db
        .from('profiles')
        .select('id, company_id, role')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();
      if (!profile?.company_id) {
        return res.status(403).json({ success: false, error: 'الحساب غير مرتبط بشركة' });
      }

      const kind = String(req.body?.kind || 'logo');
      if (!['logo', 'cover'].includes(kind)) {
        return res.status(400).json({ success: false, error: 'نوع الصورة غير معروف' });
      }
      const image = String(req.body?.image || '');
      const match = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(image);
      if (!match) {
        return res.status(400).json({ success: false, error: 'اختر صورة PNG أو JPG' });
      }
      const buffer = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
      if (buffer.length < 512) {
        return res.status(400).json({ success: false, error: 'الصورة صغيرة جدًا، جرب صورة أوضح' });
      }
      if (buffer.length > 4 * 1024 * 1024) {
        return res.status(413).json({ success: false, error: 'حجم الصورة أكبر من ٤ ميجابايت' });
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const path = `${profile.company_id}/${kind}-${Date.now()}.${ext}`;
      const { error: uploadError } = await db.storage
        .from('company-assets')
        .upload(path, buffer, { contentType: `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`, upsert: true });
      if (uploadError) {
        console.error('[API] company asset upload failed:', uploadError.message);
        return res.status(500).json({ success: false, error: 'تعذر رفع الصورة، جرب تاني' });
      }
      const { data: pub } = db.storage.from('company-assets').getPublicUrl(path);
      const column = kind === 'logo' ? 'logo_url' : 'cover_url';
      const { error: saveError } = await db
        .from('companies')
        .update({ [column]: pub?.publicUrl || null })
        .eq('id', profile.company_id);
      if (saveError) {
        console.warn('[API] company asset save failed:', saveError.message);
        return res.json({ success: true, url: pub?.publicUrl || null, saved: false });
      }
      return res.json({ success: true, url: pub?.publicUrl || null, saved: true });
    } catch (e: any) {
      console.error('[API] upload-asset failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  app.post('/api/company/payment-request', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }
      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const db = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: profile } = await db
        .from('profiles')
        .select('id, company_id, role')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();
      if (!profile || profile.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'طلب الدفع متاح لمدير الشركة فقط' });
      }

      const planCode = String(req.body?.plan_code || '').trim();
      const method = String(req.body?.payment_method || '').trim();
      const image = String(req.body?.transfer_image || '');
      if (!planCode) return res.status(400).json({ success: false, error: 'يرجى اختيار الباقة' });
      if (method !== 'instapay' && method !== 'vodafone_cash') {
        return res.status(400).json({ success: false, error: 'يرجى اختيار طريقة الدفع' });
      }
      const match = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(image);
      if (!match) {
        return res.status(400).json({ success: false, error: 'صورة التحويل مطلوبة (PNG أو JPG)' });
      }
      const buffer = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
      if (buffer.length < 1024) {
        return res.status(400).json({ success: false, error: 'الصورة غير واضحة، ارفع صورة التحويل الحقيقية' });
      }
      if (buffer.length > 6 * 1024 * 1024) {
        return res.status(413).json({ success: false, error: 'حجم الصورة أكبر من ٦ ميجابايت' });
      }

      const { data: plan } = await db
        .from('platform_subscription_plans')
        .select('id, code, name, price, currency, billing_cycle')
        .eq('code', planCode)
        .eq('is_active', true)
        .maybeSingle();
      if (!plan) return res.status(404).json({ success: false, error: 'الباقة غير متاحة' });

      const { data: company } = await db
        .from('companies')
        .select('id, name, account_code')
        .eq('id', profile.company_id)
        .maybeSingle();
      if (!company) return res.status(404).json({ success: false, error: 'الشركة غير موجودة' });

      const { data: pending } = await db
        .from('payment_requests')
        .select('id, plan_code, plan_name, amount, status, created_at')
        .eq('company_id', company.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (pending) {
        return res.status(409).json({
          success: false,
          error: 'عندك طلب دفع قيد المراجعة بالفعل. هنفعّله بعد ما نتأكد من التحويل.',
          request: pending,
        });
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const path = `${company.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: uploadError } = await db.storage
        .from('payment-proofs')
        .upload(path, buffer, { contentType: `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`, upsert: false });
      if (uploadError) {
        console.error('[API] transfer upload failed:', uploadError.message);
        return res.status(500).json({ success: false, error: 'تعذر حفظ صورة التحويل، جرب تاني' });
      }

      const { data: settings } = await db
        .from('platform_settings')
        .select('value')
        .eq('key', 'general')
        .maybeSingle();
      const receivingNumber: string | null = (settings?.value as any)?.payment_receiving_number || null;

      const { data: request, error: insertError } = await db
        .from('payment_requests')
        .insert([{
          company_id: company.id,
          account_code: company.account_code,
          plan_id: plan.id,
          plan_code: plan.code,
          plan_name: plan.name,
          amount: plan.price,
          currency: plan.currency || 'EGP',
          billing_cycle: plan.billing_cycle,
          payment_method: method,
          receiving_number: receivingNumber,
          transfer_image_path: path,
          status: 'pending',
          requested_by: profile.id,
        }])
        .select('id, plan_code, plan_name, amount, currency, status, created_at')
        .single();
      if (insertError) {
        console.error('[API] payment request insert failed:', insertError.message);
        return res.status(500).json({ success: false, error: 'تعذر تسجيل الطلب، جرب تاني' });
      }

      // Alert the super admin's phone right away (admin PWA push).
      try {
        await sendSuperAdminPush(supabaseUrl, supabaseServiceKey, {
          title: 'طلب دفع جديد — DELIXA',
          body: `${company.name} (${company.account_code}) — ${plan.name} — ${Number(plan.price).toLocaleString('en-US')} ${plan.currency || 'EGP'}`,
          url: '/super-admin/payments',
        });
      } catch (pushError: any) {
        console.warn('[API] admin push failed:', pushError?.message || pushError);
      }

      return res.json({ success: true, request, receiving_number: receivingNumber });
    } catch (e: any) {
      console.error('[API] payment-request failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  // Topping the wallet up: the same transfer-proof flow as a package, but the
  // money lands in the wallet the moment a super admin approves it.
  app.post('/api/company/wallet/topup', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }
      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const db = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: profile } = await db
        .from('profiles')
        .select('id, company_id, role')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();
      if (!profile || profile.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'شحن المحفظة متاح لمدير الشركة فقط' });
      }

      const amount = Number(req.body?.amount);
      const method = String(req.body?.payment_method || '').trim();
      const image = String(req.body?.transfer_image || '');

      if (!Number.isFinite(amount) || amount < MIN_TOPUP) {
        return res.status(400).json({ success: false, error: `أقل مبلغ للشحن ${MIN_TOPUP} ج.م` });
      }
      if (method !== 'instapay' && method !== 'vodafone_cash') {
        return res.status(400).json({ success: false, error: 'يرجى اختيار طريقة الدفع' });
      }
      const match = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(image);
      if (!match) {
        return res.status(400).json({ success: false, error: 'صورة التحويل مطلوبة (PNG أو JPG)' });
      }
      const buffer = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
      if (buffer.length < 1024) {
        return res.status(400).json({ success: false, error: 'الصورة غير واضحة، ارفع صورة التحويل الحقيقية' });
      }
      if (buffer.length > 6 * 1024 * 1024) {
        return res.status(413).json({ success: false, error: 'حجم الصورة أكبر من ٦ ميجابايت' });
      }

      const { data: company } = await db
        .from('companies')
        .select('id, name, account_code')
        .eq('id', profile.company_id)
        .maybeSingle();
      if (!company) return res.status(404).json({ success: false, error: 'الشركة غير موجودة' });

      const { data: pending } = await db
        .from('payment_requests')
        .select('id, amount, status, created_at')
        .eq('company_id', company.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (pending) {
        return res.status(409).json({
          success: false,
          error: 'عندك طلب شحن قيد المراجعة. هنضيف الرصيد بعد ما نتأكد من التحويل.',
          request: pending,
        });
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const path = `${company.id}/${Date.now()}-topup.${ext}`;
      const { error: uploadError } = await db.storage
        .from('payment-proofs')
        .upload(path, buffer, { contentType: `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`, upsert: false });
      if (uploadError) {
        console.error('[API] topup upload failed:', uploadError.message);
        return res.status(500).json({ success: false, error: 'تعذر حفظ صورة التحويل، جرب تاني' });
      }

      const { data: settings } = await db
        .from('platform_settings')
        .select('value')
        .eq('key', 'general')
        .maybeSingle();
      const receivingNumber: string | null = (settings?.value as any)?.payment_receiving_number || null;

      const { data: request, error: insertError } = await db
        .from('payment_requests')
        .insert([{
          company_id: company.id,
          account_code: company.account_code,
          plan_code: 'wallet_topup',
          plan_name: 'شحن رصيد المحفظة',
          amount,
          currency: 'EGP',
          billing_cycle: 'wallet',
          purpose: 'wallet_topup',
          payment_method: method,
          receiving_number: receivingNumber,
          transfer_image_path: path,
          status: 'pending',
          requested_by: profile.id,
        }])
        .select('id, amount, status, created_at')
        .single();
      if (insertError) {
        console.error('[API] topup insert failed:', insertError.message);
        return res.status(500).json({ success: false, error: 'تعذر تسجيل الطلب، جرب تاني' });
      }

      try {
        await sendSuperAdminPush(supabaseUrl, supabaseServiceKey, {
          title: 'طلب شحن محفظة — DELIXA',
          body: `${company.name} (${company.account_code}) — ${Number(amount).toLocaleString('en-US')} EGP`,
          url: '/super-admin/payments',
        });
      } catch (pushError: any) {
        console.warn('[API] admin push failed:', pushError?.message || pushError);
      }

      return res.json({ success: true, request, receiving_number: receivingNumber });
    } catch (e: any) {
      console.error('[API] wallet topup failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  // ----------------------------------------------------------------------------
  // Company payment history (Rabeea, 2026-12-30): the company's own requests,
  // its own transfer screenshot, and the reviewer's decision. Read-only.
  // ----------------------------------------------------------------------------
  async function resolveCompanyFromRequest(req: any) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
    if (!token || !supabaseUrl || !supabaseAnonKey) return { error: 'unauthorized' as const };
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData } = await callerClient.auth.getUser(token);
    if (!userData?.user) return { error: 'unauthorized' as const };
    const db = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: profile } = await db
      .from('profiles')
      .select('id, company_id')
      .eq('auth_user_id', userData.user.id)
      .maybeSingle();
    if (!profile?.company_id) return { error: 'no_company' as const };
    return { db, profile };
  }

  app.get('/api/company/payment-requests', async (req, res) => {
    try {
      const ctx = await resolveCompanyFromRequest(req);
      if ('error' in ctx) {
        return res.status(ctx.error === 'no_company' ? 404 : 401).json({
          success: false,
          error: ctx.error === 'no_company' ? 'لا توجد شركة مرتبطة بالحساب' : 'غير مصرح',
        });
      }
      const { db, profile } = ctx;
      const { data: rows, error } = await db
        .from('payment_requests')
        .select('id, plan_code, plan_name, amount, currency, billing_cycle, payment_method, status, rejection_reason, created_at, reviewed_at, transfer_image_path')
        .eq('company_id', profile.company_id)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) return res.status(500).json({ success: false, error: error.message });

      const requests = (rows || []).map((r: any) => ({
        id: r.id,
        plan_code: r.plan_code,
        plan_name: r.plan_name,
        amount: Number(r.amount || 0),
        currency: r.currency || 'EGP',
        billing_cycle: r.billing_cycle,
        payment_method: r.payment_method,
        status: r.status,
        rejection_reason: r.rejection_reason,
        created_at: r.created_at,
        reviewed_at: r.reviewed_at,
        has_proof: Boolean(r.transfer_image_path),
      }));

      const approved = requests.filter((r: any) => r.status === 'approved');
      const byDecision = approved.slice().sort((a: any, b: any) =>
        new Date(b.reviewed_at || b.created_at).getTime() - new Date(a.reviewed_at || a.created_at).getTime());
      const last = byDecision[0] || null;

      return res.json({
        success: true,
        requests,
        summary: {
          total_paid: approved.reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0),
          approved_count: approved.length,
          request_count: requests.length,
          pending_count: requests.filter((r: any) => r.status === 'pending').length,
          rejected_count: requests.filter((r: any) => r.status === 'rejected').length,
          currency: requests[0]?.currency || 'EGP',
          last_payment: last
            ? {
                amount: Number(last.amount || 0),
                currency: last.currency || 'EGP',
                plan_name: last.plan_name || '',
                paid_at: last.reviewed_at || last.created_at,
              }
            : null,
        },
      });
    } catch (e: any) {
      console.error('[API] company payment-requests failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  app.get('/api/company/payment-requests/:id/proof', async (req, res) => {
    try {
      const ctx = await resolveCompanyFromRequest(req);
      if ('error' in ctx) {
        return res.status(ctx.error === 'no_company' ? 404 : 401).json({
          success: false,
          error: ctx.error === 'no_company' ? 'لا توجد شركة مرتبطة بالحساب' : 'غير مصرح',
        });
      }
      const { db, profile } = ctx;
      const { data: request } = await db
        .from('payment_requests')
        .select('id, company_id, transfer_image_path')
        .eq('id', req.params.id)
        .maybeSingle();
      if (!request) return res.status(404).json({ success: false, error: 'الطلب غير موجود' });
      // A company may only open the screenshots it uploaded itself.
      if (request.company_id !== profile.company_id) {
        return res.status(403).json({ success: false, error: 'غير مصرح' });
      }
      if (!request.transfer_image_path) {
        return res.status(404).json({ success: false, error: 'لا توجد صورة تحويل لهذا الطلب' });
      }
      const { data: signed, error } = await db.storage
        .from('payment-proofs')
        .createSignedUrl(request.transfer_image_path, 3600);
      if (error || !signed?.signedUrl) {
        return res.status(500).json({ success: false, error: error?.message || 'تعذر إنشاء رابط الصورة' });
      }
      return res.json({ success: true, url: signed.signedUrl, expires_in: 3600 });
    } catch (e: any) {
      console.error('[API] company payment proof failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  // ============================================================================
  // COURIER LOGIN (server verified)
  // Couriers sign in with an employee code + password. The lookup, the password
  // check and the company resolution all happen here with the service role, so
  // the couriers table is never readable by an anonymous browser. On success we
  // hand back a real Supabase session for that courier, so every later read is
  // scoped by RLS to their own company and their own shipments.
  // ============================================================================
  const courierLoginAttempts = new Map<string, { count: number; first: number }>();
  const COURIER_LOGIN_WINDOW_MS = 10 * 60 * 1000;
  const COURIER_LOGIN_MAX = 12;

  function courierRateLimited(key: string): boolean {
    const now = Date.now();
    const entry = courierLoginAttempts.get(key);
    if (!entry || now - entry.first > COURIER_LOGIN_WINDOW_MS) {
      courierLoginAttempts.set(key, { count: 1, first: now });
      return false;
    }
    entry.count += 1;
    return entry.count > COURIER_LOGIN_MAX;
  }

  async function ensureCourierAuthSession(courier: any, company: any) {
    if (!supabaseUrl || !supabaseServiceKey) return null;
    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const anon = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const companyShort = String(courier.company_id || '').replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase();
    const email = `${String(courier.employee_id || courier.id).toLowerCase()}.${companyShort}@courier.delixa.app`;

    // Newer Supabase versions return the token inside action_link instead of
    // properties.hashed_token, so accept both shapes.
    const extractToken = (data: any): string | null => {
      const hashed = data?.properties?.hashed_token;
      if (hashed) return hashed;
      try {
        const action = data?.action_link || data?.properties?.action_link;
        if (!action) return null;
        return new URL(action).searchParams.get('token');
      } catch {
        return null;
      }
    };

    let authUserId: string | null = null;
    // Create the auth user first: generateLink() silently CREATES an unknown
    // email, and a user created that way carries no metadata, so the signup
    // trigger would provision a brand-new company for a courier.
    const created = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: {
        role: 'courier',
        company_id: courier.company_id,
        full_name: courier.full_name,
        phone: courier.phone,
      },
    });
    if (created.error && !/already|exists|registered/i.test(created.error.message || '')) {
      console.warn('[API] courier auth user create failed:', created.error.message);
      return null;
    }
    authUserId = created.data?.user?.id || null;
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    const tokenHash = extractToken(link.data);
    if (!tokenHash) return null;

    const verified = await anon.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
    if (verified.error || !verified.data?.session) return null;

    // Make sure the courier row points at this auth user's profile, so the RLS
    // helpers (get_auth_courier_id / get_auth_company_id) resolve correctly.
    if (!authUserId) authUserId = verified.data.user?.id || null;
    if (authUserId) {
      const { data: profile } = await admin
        .from('profiles')
        .select('id, company_id')
        .eq('auth_user_id', authUserId)
        .maybeSingle();
      if (!profile) {
        // Legacy auth user whose profile was removed (older signups could create
        // a junk company): provision the courier profile explicitly.
        await admin.from('profiles').insert([{
          auth_user_id: authUserId,
          company_id: courier.company_id,
          full_name: courier.full_name,
          phone: courier.phone,
          role: 'courier',
        }]);
      }
      if (profile) {
        // Repair a profile that was provisioned without the courier metadata
        // (role/company), then point the courier row at it so the RLS helpers
        // (get_auth_company_id / get_auth_courier_id) resolve.
        if (profile.company_id !== courier.company_id) {
          await admin.from('profiles').update({ company_id: courier.company_id, role: 'courier' }).eq('id', profile.id);
        }
        if (courier.profile_id !== profile.id) {
          await admin.from('couriers').update({ profile_id: profile.id }).eq('id', courier.id);
        }
      }
    }
    return verified.data.session;
  }


/**
 * Resolve the courier record for an authenticated auth user.
 * `couriers` has no auth_user_id column: the link is
 * profiles.auth_user_id -> couriers.profile_id (older rows used couriers.id).
 */
async function resolveCourierForAuthUser(dbClient: any, authUserId: string): Promise<{ id: string; company_id: string } | null> {
  const { data: profile } = await dbClient
    .from('profiles')
    .select('id, role, company_id')
    .eq('auth_user_id', authUserId)
    .maybeSingle();
  if (!profile) return null;
  const { data: byProfile } = await dbClient
    .from('couriers')
    .select('id, company_id')
    .eq('profile_id', profile.id)
    .maybeSingle();
  if (byProfile) return byProfile;
  const { data: byId } = await dbClient
    .from('couriers')
    .select('id, company_id')
    .eq('id', profile.id)
    .maybeSingle();
  return byId || null;
}

  app.post('/api/courier/login', async (req, res) => {
    try {
      const { employee_id, password, company_id } = req.body || {};
      if (!employee_id || !password) {
        return res.status(400).json({ success: false, error: 'يرجى إدخال كود الموظف وكلمة المرور' });
      }
      if (!supabaseUrl || !supabaseServiceKey) {
        return res.status(500).json({ success: false, error: 'server not configured' });
      }
      const ip = (req.headers['x-forwarded-for'] as string || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
      if (courierRateLimited(`${ip}:${normalizeEmployeeId(employee_id)}`)) {
        return res.status(429).json({ success: false, error: 'محاولات كثيرة، يرجى المحاولة بعد قليل' });
      }

      const db = createClient(supabaseUrl, supabaseServiceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const clean = normalizeEmployeeId(employee_id);
      const fetchMatches = async (value: string) => {
        let q = db.from('couriers').select('*').ilike('employee_id', value);
        if (company_id) q = q.eq('company_id', company_id);
        const { data } = await q;
        return (data || []) as any[];
      };
      let matches = await fetchMatches(clean);
      if (matches.length === 0) matches = await fetchMatches(String(employee_id).trim());
      if (matches.length === 0) {
        return res.status(401).json({ success: false, error: 'كود الموظف غير صحيح أو غير مسجل' });
      }

      const companyIds = Array.from(new Set(matches.map((m) => m.company_id)));
      if (!company_id && companyIds.length > 1) {
        const { data: comps } = await db.from('companies').select('id, name').in('id', companyIds);
        return res.status(409).json({
          success: false,
          needsCompany: true,
          companies: comps || [],
          error: 'كود الموظف مستخدم في أكثر من شركة. اختر الشركة التابع لها.',
        });
      }

      const courier = matches[0];
      if (courier.status !== 'active') {
        return res.status(403).json({ success: false, error: 'حساب المندوب غير نشط، يرجى مراجعة إدارة الشركة' });
      }
      if (!verifyCourierPassword(password, courier.password_hash || courier.password || '', courier.employee_id)) {
        return res.status(401).json({ success: false, error: 'كلمة المرور غير صحيحة' });
      }

      const { data: company } = await db
        .from('companies')
        .select('id, name, phone, logo_url, status, subscription_end_date, plan_name, is_trial, delivery_slots')
        .eq('id', courier.company_id)
        .maybeSingle();
      if (!company) {
        return res.status(404).json({ success: false, error: 'شركة الشحن التابعة للمندوب غير متوفرة' });
      }
      if (company.status === 'suspended' || company.status === 'disabled') {
        return res.status(403).json({ success: false, error: 'حساب الشركة موقوف حالياً. يرجى التواصل مع إدارة DELIXA.' });
      }

      let session: any = null;
      try {
        session = await ensureCourierAuthSession(courier, company);
      } catch (sessionErr: any) {
        console.warn('[API] courier session minting failed:', sessionErr?.message || sessionErr);
      }

      const safeCourier: any = { ...courier };
      delete safeCourier.password_hash;
      delete safeCourier.password;
      return res.json({ success: true, courier: safeCourier, company, session });
    } catch (e: any) {
      console.error('[API] courier login failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'حدث خطأ داخلي' });
    }
  });

  // GET /api/courier/resolve-token/:token -> Resolves a public token to an order ID for couriers
  app.get('/api/courier/resolve-token/:token', async (req, res) => {
    try {
      const rawToken = (req.params.token || '').trim();
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'Invalid session' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      
      const { data: profile } = await dbClient.from('profiles').select('role, company_id').eq('auth_user_id', userData.user.id).maybeSingle();
      if (!profile || profile.role !== 'courier') {
        return res.status(403).json({ success: false, error: 'الحساب ده مش حساب مندوب. سجّل دخول من بوابة المندوب.' });
      }

      const courierRec = await resolveCourierForAuthUser(dbClient, userData.user.id);
      if (!courierRec) {
        return res.status(403).json({ success: false, error: 'مفيش ملف مندوب مرتبط بالحساب ده. كلّم إدارة الشركة.' });
      }

      let { data: order } = await dbClient.from('orders').select('id, company_id, courier_id').eq('confirmation_token', rawToken).maybeSingle();
      if (!order && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawToken)) {
        const { data: byId } = await dbClient.from('orders').select('id, company_id, courier_id').eq('id', rawToken).maybeSingle();
        if (byId) order = byId;
      }

      if (!order) {
        return res.status(404).json({ success: false, error: 'الشحنة مش موجودة. اتأكد إن الكود اللي على الباركود بتاع الشحنة.' });
      }
      if (order.company_id !== profile.company_id) {
        return res.status(403).json({ success: false, error: 'الشحنة دي تابعة لشركة تانية.' });
      }
      if (order.courier_id !== courierRec.id) {
        return res.status(403).json({ success: false, error: 'الشحنة دي مش مسندة لك. كلّم إدارة الشركة لو المفروض تكون لك.' });
      }

      return res.json({ success: true, order_id: order.id });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });


  
  // GET /api/orders/:id/notes -> Get order notes
  app.get('/api/orders/:id/notes', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'Invalid session' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: notes, error } = await dbClient.from('order_notes').select('*').eq('order_id', req.params.id).order('created_at', { ascending: false });
      
      if (error) {
        // Fallback if table doesn't exist yet
        return res.json({ success: true, notes: [] });
      }
      return res.json({ success: true, notes: notes || [] });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // POST /api/orders/:id/notes -> Add a new note
  app.post('/api/orders/:id/notes', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'Invalid session' });

      const { text, company_id, author_type, author_name } = req.body;
      if (!text || !company_id) return res.status(400).json({ success: false, error: 'Missing note data' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      
      // Security Check: If courier, verify order assignment
      if (author_type === 'courier') {
        const { data: profile } = await dbClient.from('profiles').select('role, company_id').eq('auth_user_id', userData.user.id).maybeSingle();
        if (!profile || profile.role !== 'courier') return res.status(403).json({ success: false, error: 'الحساب ده مش حساب مندوب' });
        const courierRec = await resolveCourierForAuthUser(dbClient, userData.user.id);
        if (!courierRec) return res.status(403).json({ success: false, error: 'مفيش ملف مندوب مرتبط بالحساب ده' });
        const { data: order } = await dbClient.from('orders').select('courier_id, company_id').eq('id', req.params.id).maybeSingle();
        if (!order || order.company_id !== profile.company_id || order.courier_id !== courierRec.id) {
          return res.status(403).json({ success: false, error: 'Order not assigned to this courier' });
        }
      }

      const { data: note, error } = await dbClient.from('order_notes').insert([{
        order_id: req.params.id,
        company_id,
        author_id: userData.user.id,
        author_type: author_type || 'system',
        author_name: author_name || 'System',
        text
      }]).select().single();

      if (error) {
        console.warn('Could not insert into order_notes, it might not exist yet.', error);
        return res.status(500).json({ success: false, error: 'Table might not exist yet. Run migration.' });
      }

      // Record event if possible
      await dbClient.from('order_events').insert([{
        company_id,
        order_id: req.params.id,
        event_type: 'status_changed', // Fallback
        actor: author_type,
        actor_name: author_name,
        details: `تم إضافة ملاحظة: ${text}`
      }]);

      return res.json({ success: true, note });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });


  // ============================================================================
  // CUSTOMER SHIPMENT CONFIRMATION & SELF-SERVICE PUBLIC API ENDPOINTS
  // ============================================================================

  function formatPublicShipment(order: any, merchant: any = null, company: any = null) {
    return {
      token: order.confirmation_token,
      order_number: order.order_number,
      status: order.status,
      customer_name: order.customer_name,
      customer_phone: order.customer_phone,
      customer_address: order.customer_address,
      city_area: order.city_area,
      governorate: order.governorate,
      customer_landmark: order.customer_landmark,
      cod_amount: Number(order.cod_amount) || 0,
      delivery_date: order.delivery_date,
      delivery_from: order.delivery_from,
      delivery_to: order.delivery_to,
      customer_response_status: order.customer_response_status || 'pending',
      customer_responded_at: order.customer_responded_at,
      customer_selected_date: order.customer_selected_date,
      customer_selected_from: order.customer_selected_from,
      customer_selected_to: order.customer_selected_to,
      customer_note: order.customer_note,
      customer_cancellation_reason: order.customer_cancellation_reason,
      created_at: order.created_at,
      link_opened_at: order.link_opened_at,
      last_link_opened_at: order.last_link_opened_at,
      link_open_count: order.link_open_count || 0,
      merchant: merchant ? {
        store_name: merchant.store_name,
        brand_name: merchant.brand_name || null,
        logo_url: merchant.logo_url || null,
      } : null,
      company: company ? {
        name: company.name || 'Delixa Logistics',
        phone: company.phone || null,
      } : null,
    };
  }

  // GET /api/customer/shipment/:token -> Fetch shipment details & record link open
  app.get('/api/customer/shipment/:token', async (req, res) => {
    try {
      const rawToken = (req.params.token || '').trim();
      if (!rawToken) {
        return res.status(400).json({ success: false, code: 'INVALID_TOKEN', error: 'رمز الرابط غير صالح' });
      }

      if (!supabaseUrl || !supabaseAnonKey) {
        return res.status(503).json({ success: false, code: 'DB_UNAVAILABLE', error: 'خدمة قاعدة البيانات غير متوفرة حالياً' });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      // 1. Fetch Order by confirmation_token (or id if UUID)
      let { data: order, error: orderError } = await dbClient
        .from('orders')
        .select('*')
        .eq('confirmation_token', rawToken)
        .maybeSingle();

      if (!order && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawToken)) {
        const { data: byId } = await dbClient
          .from('orders')
          .select('*')
          .eq('id', rawToken)
          .maybeSingle();
        if (byId) order = byId;
      }

      if (orderError && !order) {
        console.error('Customer shipment fetch error:', orderError);
        return res.status(500).json({ success: false, code: 'SERVER_ERROR', error: 'حدث خطأ أثناء جلب بيانات الشحنة' });
      }

      if (!order) {
        return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'لم يتم العثور على الشحنة. قد يكون الرابط خاطئاً أو غير موجود.' });
      }

      // 2. Check Expiration
      if (order.confirmation_token_expires_at) {
        const expiresAt = new Date(order.confirmation_token_expires_at).getTime();
        if (!isNaN(expiresAt) && expiresAt < Date.now()) {
          return res.status(410).json({ success: false, code: 'EXPIRED', error: 'عذراً، هذا الرابط انتهت صلاحيته. يرجى التواصل مع المتجر أو شركة التوصيل.' });
        }
      }

      // 3. Record Link Opened in DB (Increment counter & update timestamps)
      const nowIso = new Date().toISOString();
      const newOpenCount = (order.link_open_count || 0) + 1;
      const updateData: Record<string, any> = {
        link_open_count: newOpenCount,
        last_link_opened_at: nowIso,
      };
      if (!order.link_opened_at) {
        updateData.link_opened_at = nowIso;
      }

      await dbClient.from('orders').update(updateData).eq('id', order.id);

      // Record Order Event in order_events table
      try {
        await dbClient.from('order_events').insert([{
          company_id: order.company_id,
          order_id: order.id,
          event_type: 'link_opened',
          actor: 'customer',
          actor_name: order.customer_name || 'العميل',
          details: `فتح العميل رابط التأكيد والتتبع من هاتفه (الفتح رقم ${newOpenCount})`,
          created_at: nowIso,
        }]);
      } catch (err: any) {
        console.warn('Order event link_opened log warning:', err?.message || err);
      }

      // 4. Fetch Merchant & Company info
      const [merchantRes, companyRes] = await Promise.all([
        order.merchant_id
          ? dbClient.from('merchants').select('store_name, brand_name, phone, whatsapp, logo_url').eq('id', order.merchant_id).maybeSingle()
          : Promise.resolve({ data: null }),
        order.company_id
          ? dbClient.from('companies').select('name, phone').eq('id', order.company_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      const publicData = formatPublicShipment(
        { ...order, ...updateData },
        merchantRes.data,
        companyRes.data
      );

      return res.json({
        success: true,
        shipment: publicData,
      });
    } catch (err: any) {
      console.error('Customer shipment API exception:', err);
      return res.status(500).json({ success: false, code: 'SERVER_ERROR', error: err.message || 'حدث خطأ داخلي' });
    }
  });

  // POST /api/customer/shipment/:token/confirm -> Confirm delivery today
  app.post('/api/customer/shipment/:token/confirm', async (req, res) => {
    try {
      const rawToken = (req.params.token || '').trim();
      if (!rawToken) {
        return res.status(400).json({ success: false, code: 'INVALID_TOKEN', error: 'رمز الرابط غير صالح' });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      let { data: order } = await dbClient.from('orders').select('*').eq('confirmation_token', rawToken).maybeSingle();
      if (!order && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawToken)) {
        const { data: byId } = await dbClient.from('orders').select('*').eq('id', rawToken).maybeSingle();
        if (byId) order = byId;
      }
      if (!order) {
        return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'لم يتم العثور على الشحنة' });
      }

      if (order.status === 'delivered') {
        return res.status(400).json({ success: false, code: 'ALREADY_DELIVERED', error: 'تم تسليم هذه الشحنة بالفعل' });
      }
      if (order.status === 'cancelled') {
        return res.status(400).json({ success: false, code: 'ALREADY_CANCELLED', error: 'تم إلغاء هذه الشحنة مسبقاً' });
      }

      const note = typeof req.body?.note === 'string' ? req.body.note.trim() : null;
      const nowIso = new Date().toISOString();
      const updates: Record<string, any> = {
        customer_response_status: 'confirmed',
        customer_responded_at: nowIso,
        updated_at: nowIso,
      };
      if (note) updates.customer_note = note;

      const { data: updatedOrder, error: updateErr } = await dbClient
        .from('orders')
        .update(updates)
        .eq('id', order.id)
        .select('*')
        .single();

      if (updateErr) {
        return res.status(500).json({ success: false, error: updateErr.message });
      }

      try {
        await dbClient.from('order_events').insert([{
          company_id: order.company_id,
          order_id: order.id,
          event_type: 'customer_confirmed',
          actor: 'customer',
          actor_name: order.customer_name || 'العميل',
          details: note ? `أكد العميل استلام الشحنة اليوم. ملاحظة العميل: ${note}` : 'أكد العميل استلام الشحنة في الموعد المحدد اليوم',
          created_at: nowIso,
        }]);
      } catch (_) {}

      const [merchantRes, companyRes] = await Promise.all([
        order.merchant_id ? dbClient.from('merchants').select('store_name, brand_name, phone, whatsapp, logo_url').eq('id', order.merchant_id).maybeSingle() : Promise.resolve({ data: null }),
        order.company_id ? dbClient.from('companies').select('name, phone').eq('id', order.company_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);

      return res.json({
        success: true,
        message: 'تم تأكيد موعد استلام الشحنة بنجاح',
        shipment: formatPublicShipment(updatedOrder, merchantRes.data, companyRes.data),
      });
    } catch (err: any) {
      console.error('Customer confirm API exception:', err);
      return res.status(500).json({ success: false, error: err.message || 'حدث خطأ داخلي أثناء التأكيد' });
    }
  });

  // POST /api/customer/shipment/:token/reschedule -> Reschedule delivery date/slot
  app.post('/api/customer/shipment/:token/reschedule', async (req, res) => {
    try {
      const rawToken = (req.params.token || '').trim();
      if (!rawToken) {
        return res.status(400).json({ success: false, code: 'INVALID_TOKEN', error: 'رمز الرابط غير صالح' });
      }

      const { new_date, new_from, new_to, note } = req.body || {};
      if (!new_date) {
        return res.status(400).json({ success: false, error: 'يرجى اختيار تاريخ التوصيل الجديد' });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      let { data: order } = await dbClient.from('orders').select('*').eq('confirmation_token', rawToken).maybeSingle();
      if (!order && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawToken)) {
        const { data: byId } = await dbClient.from('orders').select('*').eq('id', rawToken).maybeSingle();
        if (byId) order = byId;
      }
      if (!order) {
        return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'لم يتم العثور على الشحنة' });
      }

      if (order.status === 'delivered') {
        return res.status(400).json({ success: false, code: 'ALREADY_DELIVERED', error: 'تم تسليم هذه الشحنة بالفعل ولا يمكن إعادة جدولتها' });
      }
      if (order.status === 'cancelled') {
        return res.status(400).json({ success: false, code: 'ALREADY_CANCELLED', error: 'تم إلغاء هذه الشحنة مسبقاً' });
      }

      const nowIso = new Date().toISOString();
      const slotFrom = new_from || '12:00';
      const slotTo = new_to || '16:00';
      const updates: Record<string, any> = {
        delivery_date: new_date,
        delivery_from: slotFrom,
        delivery_to: slotTo,
        customer_selected_date: new_date,
        customer_selected_from: slotFrom,
        customer_selected_to: slotTo,
        customer_response_status: 'reschedule_requested',
        customer_responded_at: nowIso,
        updated_at: nowIso,
      };
      if (typeof note === 'string' && note.trim()) {
        updates.customer_note = note.trim();
      }

      const { data: updatedOrder, error: updateErr } = await dbClient
        .from('orders')
        .update(updates)
        .eq('id', order.id)
        .select('*')
        .single();

      if (updateErr) {
        return res.status(500).json({ success: false, error: updateErr.message });
      }

      try {
        await dbClient.from('order_events').insert([{
          company_id: order.company_id,
          order_id: order.id,
          event_type: 'customer_rescheduled',
          actor: 'customer',
          actor_name: order.customer_name || 'العميل',
          details: `طلب العميل تأجيل موعد الاستلام إلى ${new_date} (بين ${slotFrom} و ${slotTo})${note ? ` - ملاحظة: ${note}` : ''}`,
          created_at: nowIso,
        }]);
      } catch (_) {}

      const [merchantRes, companyRes] = await Promise.all([
        order.merchant_id ? dbClient.from('merchants').select('store_name, brand_name, phone, whatsapp, logo_url').eq('id', order.merchant_id).maybeSingle() : Promise.resolve({ data: null }),
        order.company_id ? dbClient.from('companies').select('name, phone').eq('id', order.company_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);

      return res.json({
        success: true,
        message: 'تم تسجيل طلب تعديل موعد الاستلام بنجاح',
        shipment: formatPublicShipment(updatedOrder, merchantRes.data, companyRes.data),
      });
    } catch (err: any) {
      console.error('Customer reschedule API exception:', err);
      return res.status(500).json({ success: false, error: err.message || 'حدث خطأ داخلي أثناء إعادة الجدولة' });
    }
  });

  // POST /api/customer/shipment/:token/cancel -> Cancel shipment
  app.post('/api/customer/shipment/:token/cancel', async (req, res) => {
    try {
      const rawToken = (req.params.token || '').trim();
      if (!rawToken) {
        return res.status(400).json({ success: false, code: 'INVALID_TOKEN', error: 'رمز الرابط غير صالح' });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      let { data: order } = await dbClient.from('orders').select('*').eq('confirmation_token', rawToken).maybeSingle();
      if (!order && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawToken)) {
        const { data: byId } = await dbClient.from('orders').select('*').eq('id', rawToken).maybeSingle();
        if (byId) order = byId;
      }
      if (!order) {
        return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'لم يتم العثور على الشحنة' });
      }

      if (order.status === 'delivered') {
        return res.status(400).json({ success: false, code: 'ALREADY_DELIVERED', error: 'لا يمكن إلغاء شحنة تم تسليمها بالفعل' });
      }

      const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'إلغاء بطلب من العميل عبر رابط التأكيد';

      const nowIso = new Date().toISOString();
      const updates: Record<string, any> = {
        status: 'cancelled',
        customer_response_status: 'cancelled',
        customer_cancellation_reason: reason,
        cancellation_source: 'customer',
        cancellation_timestamp: nowIso,
        customer_responded_at: nowIso,
        updated_at: nowIso,
      };

      const { data: updatedOrder, error: updateErr } = await dbClient
        .from('orders')
        .update(updates)
        .eq('id', order.id)
        .select('*')
        .single();

      if (updateErr) {
        return res.status(500).json({ success: false, error: updateErr.message });
      }

      try {
        await dbClient.from('order_events').insert([{
          company_id: order.company_id,
          order_id: order.id,
          event_type: 'customer_cancelled',
          actor: 'customer',
          actor_name: order.customer_name || 'العميل',
          details: `قام العميل بإلغاء الشحنة عبر رابط التأكيد. السبب: ${reason}`,
          created_at: nowIso,
        }]);
      } catch (_) {}

      const [merchantRes, companyRes] = await Promise.all([
        order.merchant_id ? dbClient.from('merchants').select('store_name, brand_name, phone, whatsapp, logo_url').eq('id', order.merchant_id).maybeSingle() : Promise.resolve({ data: null }),
        order.company_id ? dbClient.from('companies').select('name, phone').eq('id', order.company_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);

      return res.json({
        success: true,
        message: 'تم إلغاء الشحنة بناءً على طلبك',
        shipment: formatPublicShipment(updatedOrder, merchantRes.data, companyRes.data),
      });
    } catch (err: any) {
      console.error('Customer cancel API exception:', err);
      return res.status(500).json({ success: false, error: err.message || 'حدث خطأ داخلي أثناء إلغاء الشحنة' });
    }
  });

  // Helper: Enforce Subscription Validation & Read-Only Mode for Expired/Suspended Companies
  function checkCompanyWriteAccess(companyRecord: any): { allowed: boolean; error?: string } {
    if (!companyRecord) return { allowed: true };
    if (companyRecord.status === 'suspended' || companyRecord.status === 'disabled') {
      return {
        allowed: false,
        error: 'حساب شركتك موقوف حاليًا. يرجى التواصل مع إدارة منصة DELIXA.',
      };
    }
    if (companyRecord.subscription_end_date) {
      const end = new Date(companyRecord.subscription_end_date);
      const endOfDay = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999);
      if (new Date() > endOfDay) {
        return {
          allowed: false,
          error: 'انتهت فترة اشتراك شركتك. بياناتك وسجلاتك محفوظة بالكامل وتعمل بنمط القراءة فقط (Read-Only). يرجى تجديد الاشتراك لمتابعة إنشاء وتسجيل عمليات جديدة.',
        };
      }
    }
    return { allowed: true };
  }

  /**
   * How many shipments this company has used in the current billing cycle, and
   * whether that has reached the plan's cap. The arithmetic lives in
   * src/lib/planLimits.mjs so the screen and the API always agree.
   */
  async function getOrderLimitState(dbClient: any, companyId: string) {
    const { data: company } = await dbClient
      .from('companies')
      .select('id, max_orders, plan_code, subscription_start_date')
      .eq('id', companyId)
      .maybeSingle();

    let plan: any = null;
    if (company?.plan_code) {
      const { data: planRow } = await dbClient
        .from('platform_subscription_plans')
        .select('order_limit, billing_cycle')
        .eq('code', company.plan_code)
        .maybeSingle();
      plan = planRow;
    }

    const limit = effectiveLimit(company || {}, plan || {});
    const start = cycleStart(company?.subscription_start_date, plan?.billing_cycle, new Date());

    let query = dbClient
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId);
    if (start) query = query.gte('created_at', start.toISOString());
    const { count } = await query;

    const state = limitState({ used: count ?? 0, limit });
    return {
      ...state,
      cycle: plan?.billing_cycle || 'monthly',
      periodStart: start ? start.toISOString() : null,
      planCode: company?.plan_code || null,
    };
  }

  // --------------------------------------------------------------------------
  // The company wallet: a free period counted from the first shipment, then
  // one pound per shipment taken when the shipment is created. There is no
  // ceiling on shipments, couriers or merchants any more.
  // --------------------------------------------------------------------------
  /**
   * Tell a courier that a shipment is now his: a row in the bell and a web
   * push. A courier who never opened the app still gets nothing to push to,
   * so a failed push is not an error.
   */
  async function notifyCourierAssignment(
    dbClient: any,
    companyId: string,
    courierId: string,
    orderNumber: string,
    customerName?: string,
  ) {
    try {
      const { data: notification } = await dbClient
        .from('notifications')
        .insert([{
          company_id: companyId,
          recipient_role: 'courier',
          recipient_courier_id: courierId,
          type: 'order_assigned',
          title: 'شحنة جديدة مسندة إليك',
          message: `الشحنة ${orderNumber}${customerName ? ` للعميل ${customerName}` : ''} أصبحت ضمن شحناتك.`,
        }])
        .select()
        .maybeSingle();
      if (notification) {
        await sendPushForNotification(supabaseUrl, supabaseServiceKey, notification).catch(() => null);
      }
    } catch (err: any) {
      console.warn('Courier assignment notification failed:', err?.message || err);
    }
  }

  async function ensureWallet(dbClient: any, companyId: string) {
    const { data: existing } = await dbClient
      .from('company_wallets')
      .select('*')
      .eq('company_id', companyId)
      .maybeSingle();
    if (existing) return existing;

    // The free period starts at the company's first shipment, even one created
    // before the wallet existed.
    const { data: firstOrder } = await dbClient
      .from('orders')
      .select('created_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    const freeFrom = firstOrder?.created_at ? new Date(firstOrder.created_at) : new Date();
    const until = freeUntil(freeFrom);
    const { data: created } = await dbClient
      .from('company_wallets')
      .insert([{
        company_id: companyId,
        balance: 0,
        free_from: freeFrom.toISOString(),
        free_until: until ? until.toISOString() : null,
      }])
      .select()
      .maybeSingle();
    return created || { company_id: companyId, balance: 0, free_until: until ? until.toISOString() : null };
  }

  /** How many shipments this company made in its current package month. */
  async function shipmentsThisCycle(dbClient: any, companyId: string, wallet: any) {
    const start = packageCycleStart(wallet?.free_until, new Date());
    if (!start) return 0;
    const { count } = await dbClient
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('created_at', start.toISOString());
    return count ?? 0;
  }

  /** Can this company create a shipment now, and what does it cost? */
  async function walletGate(dbClient: any, companyId: string) {
    const wallet = await ensureWallet(dbClient, companyId);
    const { data: company } = await dbClient
      .from('companies')
      .select('id, pricing_mode, package_code, pending_pricing_mode, pending_pricing_from')
      .eq('id', companyId)
      .maybeSingle();
    const used = await shipmentsThisCycle(dbClient, companyId, wallet);
    const state = pricingState({ company: company || {}, wallet, shipmentsThisCycle: used });
    return { wallet, company, state, used, allowed: !state.blocked };
  }

  /**
   * Take the shipment fee. Runs before the order is inserted so a company can
   * never end up with an unpaid shipment; if the insert then fails the caller
   * refunds with refundShipmentFee().
   */
  async function chargeShipmentFee(dbClient: any, companyId: string, meta: { orderId?: string | null; orderNumber?: string | null; actorName?: string | null } = {}) {
    const gate = await walletGate(dbClient, companyId);
    const state = gate.state;
    if (state.blocked) return { charged: 0, blocked: true, state };
    if (!(state.charge > 0)) return { charged: 0, blocked: false, state };

    const { balance, charged } = applyCharge(state.balance, state.charge);
    if (charged <= 0) return { charged: 0, blocked: true, state };

    await dbClient
      .from('company_wallets')
      .update({ balance, updated_at: new Date().toISOString() })
      .eq('company_id', companyId);

    await dbClient.from('wallet_transactions').insert([{
      company_id: companyId,
      type: 'shipment_fee',
      amount: -charged,
      balance_before: state.balance,
      balance_after: balance,
      order_id: meta.orderId || null,
      order_number: meta.orderNumber || null,
      description: meta.orderNumber ? `خصم شحنة ${meta.orderNumber}` : 'خصم شحنة',
      created_by: meta.actorName || 'النظام',
    }]);

    return { charged, blocked: false, state, balanceAfter: balance };
  }

  /** Give a charge back when the shipment it paid for was never created. */
  async function refundShipmentFee(dbClient: any, companyId: string, amount: number, reason: string) {
    if (!(amount > 0)) return;
    const wallet = await ensureWallet(dbClient, companyId);
    const before = Math.max(0, Number(wallet?.balance) || 0);
    const after = applyTopUp(before, amount);
    await dbClient
      .from('company_wallets')
      .update({ balance: after, updated_at: new Date().toISOString() })
      .eq('company_id', companyId);
    await dbClient.from('wallet_transactions').insert([{
      company_id: companyId,
      type: 'adjustment',
      amount,
      balance_before: before,
      balance_after: after,
      description: reason,
      created_by: 'النظام',
    }]);
  }

  /** The message a company sees when its balance cannot cover a shipment. */
  function walletEmptyMessageAr(state: any) {
    return pricingBlockMessageAr(state);
  }

  // 2. Admin Create Courier Endpoint
  app.post('/api/admin/create-courier', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({
          success: false,
          error: 'غير مصرح: يرجى تسجيل الدخول كمدير شركة واستخدام رمز مصادقة صالح',
        });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await callerClient.auth.getUser(token);

      if (userError || !userData?.user) {
        return res.status(401).json({
          success: false,
          error: 'جلسة تسجيل الدخول منتهية أو غير صالحة. يرجى إعادة تسجيل الدخول.',
        });
      }

      const adminAuthUserId = userData.user.id;

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: adminProfile, error: profError } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', adminAuthUserId)
        .maybeSingle();

      if (profError || !adminProfile || adminProfile.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'غير مصرح: حسابك لا يملك صلاحيات المدير لإنشاء المناديب',
        });
      }

      const companyId = adminProfile.company_id;

      const { data: companyRecord } = await dbClient
        .from('companies')
        .select('id, name, status, subscription_end_date, plan_name')
        .eq('id', companyId)
        .maybeSingle();

      const accessCheck = checkCompanyWriteAccess(companyRecord);
      if (!accessCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: accessCheck.error,
        });
      }

      const { employee_id, full_name, phone, area, password, password_hash, status } = req.body;

      if (!employee_id || !full_name || !phone || !area) {
        return res.status(400).json({
          success: false,
          error: 'يرجى استكمال جميع بيانات المندوب (كود الموظف، الاسم، الهاتف، منطقة التغطية)',
        });
      }

      const cleanEmpId = employee_id.trim().toUpperCase();

      const { data: existingCourier } = await dbClient
        .from('couriers')
        .select('id')
        .eq('company_id', companyId)
        .ilike('employee_id', cleanEmpId)
        .maybeSingle();

      if (existingCourier) {
        return res.status(400).json({
          success: false,
          error: `كود الموظف (${cleanEmpId}) مسجل مسبقاً في هذه الشركة`,
        });
      }

      const cleanCompanyFragment = companyId.replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase();
      const cleanEmpFragment = cleanEmpId.replace(/[^a-z0-9]/gi, '').toLowerCase();
      const courierEmail = `${cleanEmpFragment}.${cleanCompanyFragment}@courier.delixa.app`;
      const courierPassword = password || '123456';

      let courierAuthUserId: string | null = null;

      if (supabaseServiceKey) {
        const { data: createdAuthUser, error: authCreateErr } = await dbClient.auth.admin.createUser({
          email: courierEmail,
          password: courierPassword,
          email_confirm: true,
          user_metadata: {
            role: 'courier',
            company_id: companyId,
            employee_id: cleanEmpId,
            full_name: full_name.trim(),
            phone: phone.trim(),
          },
        });

        if (authCreateErr) {
          if (authCreateErr.message?.includes('already registered') || authCreateErr.message?.includes('exists')) {
            const { data: listData } = await dbClient.auth.admin.listUsers();
            const existingUser = (listData?.users || []).find((u: any) => u.email === courierEmail);
            if (existingUser) {
              courierAuthUserId = existingUser.id;
            } else {
              return res.status(400).json({ success: false, error: authCreateErr.message });
            }
          } else {
            return res.status(400).json({ success: false, error: authCreateErr.message });
          }
        } else if (createdAuthUser?.user) {
          courierAuthUserId = createdAuthUser.user.id;
        }
      } else {
        const unpersistedClient = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });

        const { data: signUpData, error: signUpErr } = await unpersistedClient.auth.signUp({
          email: courierEmail,
          password: courierPassword,
          options: {
            data: {
              role: 'courier',
              company_id: companyId,
              employee_id: cleanEmpId,
              full_name: full_name.trim(),
              phone: phone.trim(),
            },
          },
        });

        if (signUpErr && !signUpData?.user) {
          return res.status(400).json({
            success: false,
            error: signUpErr.message || 'فشل إنشاء حساب المصادقة للمندوب في Supabase Auth',
          });
        }

        if (signUpData?.user) {
          courierAuthUserId = signUpData.user.id;
        }
      }

      if (!courierAuthUserId) {
        return res.status(500).json({
          success: false,
          error: 'تعذر إنشاء أو استرجاع معرف المصادقة UUID للمندوب',
        });
      }

      let profileRecord: any = null;
      const { data: existingProfile } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', courierAuthUserId)
        .maybeSingle();

      if (existingProfile) {
        profileRecord = existingProfile;
      } else {
        const { data: newProfile, error: profileInsertErr } = await dbClient
          .from('profiles')
          .insert([{
            auth_user_id: courierAuthUserId,
            company_id: companyId,
            full_name: full_name.trim(),
            phone: phone.trim(),
            role: 'courier',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }])
          .select('*')
          .single();

        if (profileInsertErr) {
          return res.status(400).json({
            success: false,
            error: `فشل إنشاء الملف الشخصي للمندوب: ${profileInsertErr.message}`,
          });
        }
        profileRecord = newProfile;
      }

      const newCourierData: Record<string, any> = {
        company_id: companyId,
        profile_id: profileRecord.id,
        employee_id: cleanEmpId,
        full_name: full_name.trim(),
        phone: phone.trim(),
        area: area.trim(),
        password_hash: password_hash || (courierPassword ? hashPassword(courierPassword) : undefined),
        status: status || 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { data: createdCourier, error: courierInsertErr } = await dbClient
        .from('couriers')
        .insert([newCourierData])
        .select('*')
        .single();

      if (courierInsertErr) {
        return res.status(400).json({
          success: false,
          error: `فشل حفظ المندوب في قاعدة البيانات: ${courierInsertErr.message}`,
        });
      }

      return res.json({
        success: true,
        courier: createdCourier,
      });
    } catch (err: any) {
      console.error('API create-courier exception:', err);
      return res.status(500).json({
        success: false,
        error: err.message || 'حدث خطأ داخلي أثناء إنشاء المندوب',
      });
    }
  });

  // 3. Admin Create Merchant Endpoint
  app.post('/api/admin/create-merchant', requirePermission('merchants.create'), async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({
          success: false,
          error: 'غير مصرح: يرجى تسجيل الدخول كمدير شركة واستخدام رمز مصادقة صالح',
        });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await callerClient.auth.getUser(token);

      if (userError || !userData?.user) {
        return res.status(401).json({
          success: false,
          error: 'جلسة تسجيل الدخول منتهية أو غير صالحة',
        });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: adminProfile, error: profError } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (profError || !adminProfile || adminProfile.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'غير مصرح: حسابك لا يملك صلاحيات المدير لإنشاء المتاجر',
        });
      }

      const companyId = adminProfile.company_id;

      const { data: companyRecord } = await dbClient
        .from('companies')
        .select('id, name, status, subscription_end_date, plan_name')
        .eq('id', companyId)
        .maybeSingle();

      const accessCheck = checkCompanyWriteAccess(companyRecord);
      if (!accessCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: accessCheck.error,
        });
      }

      const { store_name, owner_name, brand_name, phone, whatsapp, email, address, logo_url, notes, status } = req.body;

      if (!store_name || !owner_name || !phone || !address) {
        return res.status(400).json({
          success: false,
          error: 'يرجى استكمال جميع بيانات المتجر الأساسية (اسم المتجر، اسم المالك، الهاتف، العنوان)',
        });
      }

      const newMerchant: Record<string, any> = {
        company_id: companyId,
        store_name: store_name.trim(),
        owner_name: owner_name.trim(),
        brand_name: typeof brand_name === 'string' && brand_name.trim() ? brand_name.trim() : null,
        phone: phone.trim(),
        whatsapp: typeof whatsapp === 'string' && whatsapp.trim() ? whatsapp.trim() : null,
        email: typeof email === 'string' && email.trim() ? email.trim() : null,
        address: address.trim(),
        logo_url: typeof logo_url === 'string' && logo_url.trim() ? logo_url.trim() : null,
        notes: typeof notes === 'string' && notes.trim() ? notes.trim() : null,
        status: status === 'inactive' ? 'inactive' : 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { data: createdMerchant, error: insertError } = await dbClient
        .from('merchants')
        .insert([newMerchant])
        .select('*')
        .single();

      if (insertError) {
        console.error('API create-merchant db error:', insertError);
        return res.status(400).json({ success: false, error: insertError.message });
      }

      return res.json({
        success: true,
        merchant: createdMerchant,
      });
    } catch (err: any) {
      console.error('API create-merchant exception:', err);
      return res.status(500).json({
        success: false,
        error: err.message || 'حدث خطأ داخلي أثناء إنشاء المتجر',
      });
    }
  });

  // 4. Admin Update Merchant Endpoint
  app.put('/api/admin/update-merchant/:id', requirePermission('merchants.edit'), async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      const merchantId = req.params.id;

      if (!token || !supabaseUrl || !supabaseAnonKey || !merchantId) {
        return res.status(401).json({
          success: false,
          error: 'غير مصرح أو معرف المتجر غير صالح',
        });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await callerClient.auth.getUser(token);

      if (userError || !userData?.user) {
        return res.status(401).json({
          success: false,
          error: 'جلسة تسجيل الدخول منتهية أو غير صالحة',
        });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: adminProfile, error: profError } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (profError || !adminProfile || adminProfile.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'غير مصرح: حسابك لا يملك صلاحيات المدير لتعديل المتاجر',
        });
      }

      const companyId = adminProfile.company_id;

      const { data: companyRecord } = await dbClient
        .from('companies')
        .select('id, name, status')
        .eq('id', companyId)
        .maybeSingle();

      if (companyRecord && (companyRecord.status === 'suspended' || companyRecord.status === 'disabled')) {
        return res.status(403).json({
          success: false,
          error: 'حساب شركتك موقوف حاليًا. يرجى التواصل مع إدارة DELIXA.',
        });
      }

      const raw = req.body || {};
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

      const { data: updatedMerchant, error: updateError } = await dbClient
        .from('merchants')
        .update(updates)
        .eq('id', merchantId)
        .eq('company_id', companyId)
        .select('*')
        .single();

      if (updateError) {
        console.error('API update-merchant db error:', updateError);
        return res.status(400).json({ success: false, error: updateError.message });
      }

      return res.json({
        success: true,
        merchant: updatedMerchant,
      });
    } catch (err: any) {
      console.error('API update-merchant exception:', err);
      return res.status(500).json({
        success: false,
        error: err.message || 'حدث خطأ داخلي أثناء تعديل بيانات المتجر',
      });
    }
  });

  // 4b. Admin Create Order Endpoint
  app.post('/api/admin/create-order', requirePermission('orders.create'), async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({
          success: false,
          error: 'غير مصرح: يرجى تسجيل الدخول واستخدام رمز مصادقة صالح',
        });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await callerClient.auth.getUser(token);

      if (userError || !userData?.user) {
        return res.status(401).json({
          success: false,
          error: 'جلسة تسجيل الدخول منتهية أو غير صالحة',
        });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: profile, error: profError } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (profError || !profile || (profile.role !== 'admin' && profile.role !== 'courier')) {
        return res.status(403).json({
          success: false,
          error: 'غير مصرح لإنشاء الشحنات',
        });
      }

      const companyId = profile.company_id;

      const { data: companyRecord } = await dbClient
        .from('companies')
        .select('id, name, status, subscription_end_date, plan_name')
        .eq('id', companyId)
        .maybeSingle();

      const accessCheck = checkCompanyWriteAccess(companyRecord);
      if (!accessCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: accessCheck.error,
        });
      }

      const body = req.body || {};
      const {
        merchant_id,
        courier_id,
        order_number,
        customer_name,
        customer_phone,
        governorate,
        city_area,
        customer_address,
        customer_landmark,
        cod_amount,
        shipping_fee,
        delivery_date,
        delivery_from,
        delivery_to,
        notes,
        status,
      } = body;

      if (!merchant_id || !customer_name || !customer_phone || !customer_address) {
        return res.status(400).json({
          success: false,
          error: 'يرجى استكمال جميع بيانات الشحنة الإلزامية (التاجر، اسم العميل، رقم الهاتف، العنوان)',
        });
      }

      const { data: merchant } = await dbClient
        .from('merchants')
        .select('id')
        .eq('id', merchant_id)
        .eq('company_id', companyId)
        .maybeSingle();

      if (!merchant) {
        return res.status(400).json({
          success: false,
          error: 'التاجر المحدد غير تابع لهذه الشركة أو غير موجود',
        });
      }

      if (courier_id) {
        const { data: courier } = await dbClient
          .from('couriers')
          .select('id')
          .eq('id', courier_id)
          .eq('company_id', companyId)
          .maybeSingle();

        if (!courier) {
          return res.status(400).json({
            success: false,
            error: 'المندوب المحدد غير تابع لهذه الشركة',
          });
        }
      }

      const genOrderNum = order_number?.trim() || `ORD-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
      const confirmationToken = crypto.randomBytes(16).toString('hex');
      const initialStatus = status || (courier_id ? 'assigned' : 'pending');

      const newOrderData: Record<string, any> = {
        company_id: companyId,
        merchant_id,
        courier_id: courier_id || null,
        order_number: genOrderNum,
        customer_name: customer_name.trim(),
        customer_phone: customer_phone.trim(),
        governorate: governorate || 'القاهرة (Cairo)',
        city_area: city_area || 'مدينة نصر',
        customer_address: customer_address.trim(),
        customer_landmark: customer_landmark?.trim() || null,
        cod_amount: Number(cod_amount) || 0,
        shipping_fee: Number(shipping_fee) || 0,
        delivery_date: delivery_date || new Date().toISOString().split('T')[0],
        delivery_from: delivery_from || '10:00',
        delivery_to: delivery_to || '18:00',
        notes: notes?.trim() || null,
        status: initialStatus,
        confirmation_token: confirmationToken,
        customer_response_status: 'pending',
        assigned_at: courier_id ? new Date().toISOString() : null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // The wallet decides whether a new shipment can be created.
      const walletCheck = await walletGate(dbClient, companyId);
      if (!walletCheck.allowed) {
        return res.status(402).json({
          success: false,
          code: 'WALLET_EMPTY',
          error: walletEmptyMessageAr(walletCheck.state),
          wallet: walletCheck.state,
        });
      }
      const feeCharge = await chargeShipmentFee(dbClient, companyId, {
        orderNumber: genOrderNum,
        actorName: profile?.full_name || 'مدير الشركة',
      });

      let createdOrder: any = null;
      const { data: insertedOrder, error: insertError } = await dbClient
        .from('orders')
        .insert([newOrderData])
        .select('*')
        .single();

      if (insertError) {
        if (insertError.message?.includes('shipping_fee')) {
          const { shipping_fee: _fee, ...safeOrder } = newOrderData;
          const retryRes = await dbClient.from('orders').insert([safeOrder]).select('*').single();
          if (retryRes.error) {
            await refundShipmentFee(dbClient, companyId, feeCharge.charged, 'رد خصم شحنة لم تُنشأ');
            return res.status(400).json({ success: false, error: retryRes.error.message });
          }
          createdOrder = retryRes.data;
        } else {
          await refundShipmentFee(dbClient, companyId, feeCharge.charged, 'رد خصم شحنة لم تُنشأ');
          return res.status(400).json({ success: false, error: insertError.message });
        }
      } else {
        createdOrder = insertedOrder;
      }

      await dbClient.from('order_events').insert([{
        company_id: companyId,
        order_id: createdOrder.id,
        event_type: 'created',
        actor: profile.role || 'admin',
        actor_name: profile.full_name || 'مدير النظام',
        details: `تم إنشاء الشحنة رقم ${createdOrder.order_number} بنجاح`,
        created_at: new Date().toISOString(),
      }]);

      return res.json({
        success: true,
        order: createdOrder,
      });
    } catch (err: any) {
      console.error('API create-order exception:', err);
      return res.status(500).json({
        success: false,
        error: err.message || 'حدث خطأ أثناء إنشاء الشحنة',
      });
    }
  });

  // 4c. Admin Create Return Endpoint (Strictly forbidden for couriers -> returns 403)
  app.post('/api/admin/create-return', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({
          success: false,
          error: 'غير مصرح: يرجى تسجيل الدخول واستخدام رمز مصادقة صالح',
        });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await callerClient.auth.getUser(token);

      if (userError || !userData?.user) {
        return res.status(401).json({
          success: false,
          error: 'جلسة تسجيل الدخول منتهية أو غير صالحة',
        });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: profile, error: profError } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (profError || !profile) {
        return res.status(401).json({
          success: false,
          error: 'لم يتم العثور على الملف الشخصي للمستخدم',
        });
      }

      // CRITICAL: Couriers are strictly forbidden from creating returns -> 403
      if (profile.role !== 'admin') {
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          error: 'غير مصرح: إنشاء المرتجعات متاح فقط لمديري النظام (Admin). لا يملك المندوب صلاحية إنشاء مرتجع.',
        });
      }

      const companyId = profile.company_id;

      const { data: companyRecord } = await dbClient
        .from('companies')
        .select('id, name, status, subscription_end_date, plan_name')
        .eq('id', companyId)
        .maybeSingle();

      const accessCheck = checkCompanyWriteAccess(companyRecord);
      if (!accessCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: accessCheck.error,
        });
      }

      const body = req.body || {};
      const {
        order_id,
        courier_id,
        return_type,
        return_amount,
        return_shipping_cost,
        other_cost,
        total_return_amount,
        return_cost_payer,
        return_cost_amount,
        return_reason,
        other_reason,
        notes,
        status,
      } = body;

      if (!order_id || !return_reason) {
        return res.status(400).json({
          success: false,
          error: 'يرجى تحديد الشحنة وسبب الإرجاع',
        });
      }

      // Verify order belongs to this company
      const { data: order, error: orderFetchErr } = await dbClient
        .from('orders')
        .select('*')
        .eq('id', order_id)
        .eq('company_id', companyId)
        .maybeSingle();

      if (orderFetchErr || !order) {
        return res.status(404).json({
          success: false,
          error: 'الشحنة غير موجودة أو غير تابعة لهذه الشركة',
        });
      }

      // Generate return number
      const returnNumber = `RET-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      const newReturnRecord = {
        company_id: companyId,
        return_number: returnNumber,
        order_id: order.id,
        merchant_id: order.merchant_id,
        courier_id: courier_id || order.courier_id || null,
        customer_name: order.customer_name || '—',
        customer_phone: order.customer_phone || '—',
        return_address: order.customer_address || order.governorate || '—',
        return_amount: Number(return_amount) || 0,
        return_shipping_cost: Number(return_shipping_cost) || 0,
        other_cost: Number(other_cost) || 0,
        total_return_amount: Number(total_return_amount) || 0,
        return_reason,
        other_reason: other_reason?.trim() || null,
        notes: notes?.trim() || null,
        status: status || 'created',
        created_by: profile.full_name || 'مدير النظام',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { data: createdReturn, error: returnInsertErr } = await dbClient
        .from('returns')
        .insert([newReturnRecord])
        .select('*')
        .single();

      if (returnInsertErr) {
        console.error('API create-return insert error:', returnInsertErr);
        return res.status(400).json({
          success: false,
          error: 'تعذر إنشاء طلب الإرجاع. يرجى المحاولة مرة أخرى أو التواصل مع الدعم.',
        });
      }

      // Merchant is charged the return cost ONLY when the merchant bears it.
      // The payer decision is recorded as a RETURN_COST ledger row (amount 0
      // when the customer or nobody pays) so the merchant ledger never has to
      // guess from the return record alone.
      const costPayer = ['customer', 'merchant', 'none'].includes(String(return_cost_payer))
        ? String(return_cost_payer)
        : 'merchant';
      const costAmount = Math.max(0, Number(return_cost_amount ?? return_shipping_cost) || 0);
      const merchantCharge = costPayer === 'merchant' ? costAmount : 0;
      if (order.merchant_id && (costAmount > 0 || costPayer !== 'merchant')) {
        try {
          await dbClient.from('merchant_transactions').insert([{
            company_id: companyId,
            merchant_id: order.merchant_id,
            transaction_type: 'RETURN_COST',
            direction: 'debit',
            amount: merchantCharge,
            reference_type: 'return',
            reference_id: createdReturn.id,
            return_id: createdReturn.id,
            return_number: createdReturn.return_number,
            description: costPayer === 'merchant'
              ? `تكلفة شحن مرتجع رقم ${createdReturn.return_number}`
              : `مرتجع رقم ${createdReturn.return_number} — تكلفة الإرجاع على ${costPayer === 'customer' ? 'العميل' : 'لا أحد'}`,
            created_by: profile.full_name || 'مدير النظام',
            created_at: new Date().toISOString(),
          }]);
        } catch (mErr: any) {
          console.warn('Merchant transaction debit warning:', mErr?.message || mErr);
        }
      }

      // The goods value only leaves the merchant's account when the order had
      // actually been delivered and collected.
      const goodsValue = Math.max(0, (Number(return_amount) || 0) + (Number(other_cost) || 0));
      if (order.merchant_id && order.status === 'delivered' && goodsValue > 0) {
        try {
          await dbClient.from('merchant_transactions').insert([{
            company_id: companyId,
            merchant_id: order.merchant_id,
            transaction_type: 'RETURN_GOODS',
            direction: 'debit',
            amount: goodsValue,
            reference_type: 'return',
            reference_id: createdReturn.id,
            return_id: createdReturn.id,
            return_number: createdReturn.return_number,
            description: `قيمة بضاعة مرتجعة رقم ${createdReturn.return_number}`,
            created_by: profile.full_name || 'مدير النظام',
            created_at: new Date().toISOString(),
          }]);
        } catch (mErr: any) {
          console.warn('Merchant return-goods debit warning:', mErr?.message || mErr);
        }
      }

      try {
        await dbClient.from('order_events').insert([{
          company_id: companyId,
          order_id: order.id,
          return_id: createdReturn.id,
          event_type: 'return_created',
          actor: 'admin',
          actor_name: profile.full_name || 'مدير النظام',
          details: `تم إنشاء طلب إرجاع رقم ${createdReturn.return_number} (السبب: ${return_reason})`,
          created_at: new Date().toISOString(),
        }]);
      } catch (_) {}

      return res.json({
        success: true,
        return: createdReturn,
      });
    } catch (err: any) {
      console.error('API create-return exception:', err);
      return res.status(500).json({
        success: false,
        error: err.message || 'حدث خطأ داخلي أثناء إنشاء المرتجع',
      });
    }
  });

  // 5. Company Status Verification Endpoint
  app.get('/api/company/verify-status', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await callerClient.auth.getUser(token);

      if (userError || !userData?.user) {
        return res.status(401).json({ success: false, error: 'Invalid token' });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: profile } = await dbClient
        .from('profiles')
        .select('company_id, role')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (!profile?.company_id) {
        return res.status(404).json({ success: false, error: 'Profile or company not found' });
      }

      const { data: company } = await dbClient
        .from('companies')
        .select('id, name, status, subscription_end_date, plan_name')
        .eq('id', profile.company_id)
        .maybeSingle();

      const isSuspended = company ? (company.status === 'suspended' || company.status === 'disabled') : false;

      // Warn a week before the subscription ends and again on the last day.
      // The banner reads this from the response; the bell gets one row a day,
      // so a company that leaves the dashboard open is not spammed.
      const warning = subscriptionWarning(company || {});
      if (company?.id && (warning.level === 'week' || warning.level === 'last_day')) {
        try {
          const startOfDay = new Date();
          startOfDay.setHours(0, 0, 0, 0);
          const { data: existing } = await dbClient
            .from('notifications')
            .select('id')
            .eq('company_id', company.id)
            .eq('type', 'subscription_warning')
            .gte('created_at', startOfDay.toISOString())
            .limit(1);
          if (!existing || existing.length === 0) {
            await dbClient.from('notifications').insert([{
              company_id: company.id,
              recipient_role: 'admin',
              type: 'subscription_warning',
              title: warning.titleAr,
              message: warning.messageAr,
            }]);
          }
        } catch (notifyErr) {
          console.warn('Subscription warning notification failed:', notifyErr);
        }
      }

      return res.json({
        success: true,
        company: company || null,
        isSuspended,
        warning,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // How much of the plan's shipment allowance this company has used.
  app.get('/api/company/plan-usage', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: profile } = await dbClient
        .from('profiles')
        .select('company_id')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (!profile?.company_id) {
        return res.status(404).json({ success: false, error: 'لا توجد شركة مرتبطة بالحساب' });
      }

      // The wallet replaced plan caps: there is no shipment ceiling any more,
      // only a balance. The screen still shows how many shipments were made.
      const counted = await getOrderLimitState(dbClient, profile.company_id);
      const usage = { ...counted, limit: null, blocked: false, remaining: null, percent: 0 };
      return res.json({ success: true, usage });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Switching systems: a package always runs its month, so a switch lands on
  // the first day of the next one. Moving to the wallet during the free period
  // simply means the wallet starts when the free period ends.
  app.post('/api/company/pricing/switch', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }
      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: profile } = await dbClient
        .from('profiles')
        .select('company_id, role')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();
      if (!profile?.company_id || profile.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'التحويل متاح لمدير الشركة فقط' });
      }

      const mode = String(req.body?.mode || '').trim();
      if (mode !== 'wallet') {
        return res.status(400).json({
          success: false,
          error: 'الباقة بتتفعّل بعد رفع إثبات التحويل من نفس الشاشة. التحويل المباشر للمحفظة بس.',
        });
      }

      const wallet = await ensureWallet(dbClient, profile.company_id);
      const now = new Date();
      const freeEnds = wallet?.free_until ? new Date(wallet.free_until) : null;
      const cycle = packageCycleStart(wallet?.free_until, now);
      let effectiveFrom: Date;
      if (freeEnds && freeEnds.getTime() > now.getTime()) {
        effectiveFrom = freeEnds;
      } else if (cycle) {
        effectiveFrom = nextMonthStart(cycle) || now;
      } else {
        effectiveFrom = now;
      }

      const { error: updateError } = await dbClient
        .from('companies')
        .update({
          pending_pricing_mode: mode,
          pending_pricing_from: effectiveFrom.toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.company_id);
      if (updateError) return res.status(500).json({ success: false, error: updateError.message });

      return res.json({
        success: true,
        pending_mode: mode,
        effective_from: effectiveFrom.toISOString(),
        message: `هتتحول للمحفظة من ${effectiveFrom.toISOString().slice(0, 10)}. لحد اليوم ده نظامك الحالي شغال زي ما هو.`,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // The wallet: balance, free period and every movement of money.
  app.get('/api/company/wallet', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: profile } = await dbClient
        .from('profiles')
        .select('company_id')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();
      if (!profile?.company_id) {
        return res.status(404).json({ success: false, error: 'لا توجد شركة مرتبطة بالحساب' });
      }

      const wallet = await ensureWallet(dbClient, profile.company_id);
      const { data: pricingCompany } = await dbClient
        .from('companies')
        .select('id, pricing_mode, package_code, pending_pricing_mode, pending_pricing_from')
        .eq('id', profile.company_id)
        .maybeSingle();
      const used = await shipmentsThisCycle(dbClient, profile.company_id, wallet);
      const state = pricingState({ company: pricingCompany || {}, wallet, shipmentsThisCycle: used });
      const { data: rows } = await dbClient
        .from('wallet_transactions')
        .select('*')
        .eq('company_id', profile.company_id)
        .order('created_at', { ascending: false })
        .limit(300);
      const ledger = rows || [];
      const ledgerTotal = ledgerBalance(ledger);

      return res.json({
        success: true,
        wallet: state,
        packages: PACKAGES,
        free_from: wallet?.free_from || null,
        ledger,
        ledger_total: ledgerTotal,
        ledger_matches_balance: Math.abs(ledgerTotal - state.balance) < 0.01,
        min_topup: MIN_TOPUP,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Everything the company owns, in one file. Reading and exporting keep
  // working even when the subscription has ended.
  app.get('/api/company/export-all', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: profile } = await dbClient
        .from('profiles')
        .select('company_id, role')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (!profile?.company_id || profile.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'التصدير متاح لمدير الشركة فقط' });
      }

      const companyId = profile.company_id;
      const [company, orders, couriers, merchants, settlements, ledger, returns] = await Promise.all([
        dbClient.from('companies').select('*').eq('id', companyId).maybeSingle(),
        dbClient.from('orders').select('*').eq('company_id', companyId).order('created_at', { ascending: true }),
        dbClient
          .from('couriers')
          .select('id, employee_id, full_name, phone, area, status, delivery_cost_per_order, created_at')
          .eq('company_id', companyId)
          .order('created_at', { ascending: true }),
        dbClient.from('merchants').select('*').eq('company_id', companyId).order('created_at', { ascending: true }),
        dbClient.from('merchant_settlements').select('*').eq('company_id', companyId).order('created_at', { ascending: true }),
        dbClient.from('merchant_transactions').select('*').eq('company_id', companyId).order('created_at', { ascending: true }),
        dbClient.from('returns').select('*').eq('company_id', companyId).order('created_at', { ascending: true }),
      ]);

      const file = buildCompanyExport({
        company: company.data || { id: companyId },
        orders: orders.data || [],
        couriers: couriers.data || [],
        merchants: merchants.data || [],
        settlements: settlements.data || [],
        ledger: ledger.data || [],
        returns: returns.data || [],
      });

      const filename = companyExportFilename(company.data || {});
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="company-export.json"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      );
      return res.send(JSON.stringify(file, null, 2));
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ============================================================================
  // 6. SMART BULK SHIPMENTS & EXCEL IMPORT API ENDPOINTS
  // ============================================================================

  // 6.1 Create Import Batch with Rows
  app.post('/api/admin/import/create-batch', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح: يرجى تسجيل الدخول أولاً' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await callerClient.auth.getUser(token);
      if (userError || !userData?.user) {
        return res.status(401).json({ success: false, error: 'جلسة تسجيل الدخول غير صالحة' });
      }

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: adminProfile } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (!adminProfile || (adminProfile.role !== 'admin' && adminProfile.role !== 'merchant')) {
        return res.status(403).json({ success: false, error: 'غير مصرح: صلاحيات غير كافية لرفع الشحنات' });
      }

      const companyId = adminProfile.company_id;

      const { data: companyRecord } = await dbClient
        .from('companies')
        .select('id, name, status, subscription_end_date, plan_name')
        .eq('id', companyId)
        .maybeSingle();

      const accessCheck = checkCompanyWriteAccess(companyRecord);
      if (!accessCheck.allowed) {
        return res.status(403).json({ success: false, error: accessCheck.error });
      }

      const { merchant_id, filename, file_size_bytes, mapping_used, notes, rows } = req.body;

      if (!merchant_id || !rows || !Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ success: false, error: 'بيانات الدفعة غير مكتملة أو لا توجد صفوف' });
      }

      const now = new Date().toISOString();
      const batchNumber = `DLX-B-${Date.now().toString().slice(-6)}`;

      let validCount = 0;
      let errorCount = 0;
      let warningCount = 0;
      let dupCount = 0;

      rows.forEach((r: any) => {
        if (r.status === 'valid') validCount++;
        else if (r.status === 'error') errorCount++;
        else if (r.status === 'warning') warningCount++;
        if (r.is_duplicate) dupCount++;
      });

      // Insert Batch
      const { data: createdBatch, error: batchErr } = await dbClient
        .from('shipment_import_batches')
        .insert([{
          company_id: companyId,
          merchant_id,
          batch_number: batchNumber,
          uploaded_by_profile_id: adminProfile.id,
          uploaded_by_name: adminProfile.full_name || 'مدير النظام',
          uploaded_by_role: adminProfile.role,
          filename: filename || 'shipments.xlsx',
          file_size_bytes: file_size_bytes || 0,
          total_rows: rows.length,
          valid_rows: validCount + warningCount,
          warning_rows: warningCount,
          error_rows: errorCount,
          duplicate_rows: dupCount,
          imported_rows: 0,
          status: 'under_review',
          submitted_at: now,
          mapping_used: mapping_used || {},
          auto_assigned: false,
          notes: notes || '',
          created_at: now,
          updated_at: now,
        }])
        .select()
        .single();

      if (batchErr || !createdBatch) {
        return res.status(400).json({ success: false, error: batchErr?.message || 'فشل حفظ دفعة الشحنات' });
      }

      // Insert Rows
      const rowsToInsert = rows.map((r: any, idx: number) => ({
        batch_id: createdBatch.id,
        company_id: companyId,
        merchant_id,
        row_index: idx + 1,
        external_order_id: r.external_order_id || null,
        customer_name: r.customer_name || 'بدون اسم',
        customer_phone: r.customer_phone || '',
        alternative_phone: r.alternative_phone || null,
        governorate: r.governorate || 'القاهرة (Cairo)',
        city_area: r.city_area || 'المدينة',
        customer_address: r.customer_address || '',
        customer_landmark: r.customer_landmark || null,
        cod_amount: Number(r.cod_amount) || 0,
        shipping_fee: Number(r.shipping_fee) || 0,
        delivery_date: r.delivery_date || now.split('T')[0],
        delivery_from: r.delivery_from || '10:00',
        delivery_to: r.delivery_to || '18:00',
        notes: r.notes || null,
        status: r.status || 'valid',
        validation_errors: r.validation_errors || [],
        validation_warnings: r.validation_warnings || [],
        is_duplicate: Boolean(r.is_duplicate),
        duplicate_reason: r.duplicate_reason || null,
        raw_data: r.raw_data || {},
        created_at: now,
        updated_at: now,
      }));

      const { error: rowsErr } = await dbClient
        .from('shipment_import_rows')
        .insert(rowsToInsert);

      if (rowsErr) {
        console.warn('Error inserting batch rows in supabase:', rowsErr);
      }

      return res.json({
        success: true,
        batch: {
          ...createdBatch,
          rows: rowsToInsert,
        },
      });
    } catch (err: any) {
      console.error('API create-batch exception:', err);
      return res.status(500).json({ success: false, error: err.message || 'حدث خطأ في معالجة الدفعة' });
    }
  });

  // 6.2 Approve and Import Batch (Transforms Rows to Real Orders)
  app.post('/api/admin/import/batch/:batchId/approve', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: adminProfile } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (!adminProfile || adminProfile.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'غير مصرح: صلاحيات مدير الشركة مطلوبة لاعتماد الدفعات' });
      }

      const companyId = adminProfile.company_id;
      const batchId = req.params.batchId;
      const { autoAssign, ignoreDuplicates } = req.body;

      // Get Batch
      const { data: batch } = await dbClient
        .from('shipment_import_batches')
        .select('*')
        .eq('id', batchId)
        .eq('company_id', companyId)
        .maybeSingle();

      if (!batch) return res.status(404).json({ success: false, error: 'الدفعة غير موجودة' });
      if (!batch.merchant_id) {
        return res.status(400).json({
          success: false,
          error: 'الدفعة غير مرتبطة بمتجر. اختر المتجر قبل اعتماد الدفعة.',
        });
      }

      // Get Company details for shipping pricing
      const { data: companyData } = await dbClient
        .from('companies')
        .select('shipping_pricing')
        .eq('id', companyId)
        .maybeSingle();
      
      const shippingPricing = companyData?.shipping_pricing || {
        pricing_model: 'unified',
        default_shipping_fee: 50,
        governorate_rates: {}
      };

      // We use shipping_fee and cod_amount directly from the imported rows,
      // as they have already been calculated and validated by the client-side excel engine.
      
      // Get Rows
      const { data: rows } = await dbClient
        .from('shipment_import_rows')
        .select('*')
        .eq('batch_id', batchId)
        .eq('company_id', companyId);

      const validRows = (rows || []).filter((r: any) => {
        if (r.status === 'error') return false;
        if (r.status === 'imported') return false;
        if (r.is_duplicate && !ignoreDuplicates) return false;
        return true;
      });

      if (validRows.length === 0) {
        return res.status(400).json({ success: false, error: 'لا توجد شحنات صالحة للاستيراد في هذه الدفعة' });
      }

      // Fetch active couriers for auto-assignment if requested
      let activeCouriers: any[] = [];
      if (autoAssign) {
        const { data: cList } = await dbClient
          .from('couriers')
          .select('*')
          .eq('company_id', companyId)
          .eq('status', 'active');
        activeCouriers = cList || [];
      }

      const now = new Date().toISOString();
      const createdOrders: any[] = [];
      const rowErrors: string[] = [];
      let courierIdx = 0;

      for (const row of validRows) {
        let assignedCourierId: string | null = null;
        if (autoAssign && activeCouriers.length > 0) {
          const matching = activeCouriers.find((c: any) =>
            (c.area && row.customer_address && row.customer_address.includes(c.area)) ||
            (c.area && row.city_area && row.city_area.includes(c.area))
          );
          if (matching) {
            assignedCourierId = matching.id;
          } else {
            assignedCourierId = activeCouriers[courierIdx % activeCouriers.length].id;
            courierIdx++;
          }
        }

        const uniqueStr = Math.random().toString(36).substring(2, 6).toUpperCase();
        const orderNumber = `DLX-${Date.now().toString(36).toUpperCase()}-${uniqueStr}`;
        const confirmationToken = `tok_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;

        const calcShipping = Number(row.shipping_fee) || 0;
        const calcCod = Number(row.cod_amount) || 0;

        // Every shipment in the batch pays its pound like any other.
        const batchFee = await chargeShipmentFee(dbClient, companyId, {
          orderNumber,
          actorName: adminProfile.full_name || 'مدير النظام',
        });
        if (batchFee.blocked) {
          rowErrors.push(`صف ${row.row_index}: ${walletEmptyMessageAr(batchFee.state)}`);
          break;
        }

        const { data: newOrder, error: orderErr } = await dbClient
          .from('orders')
          .insert([{
            company_id: companyId,
            merchant_id: batch.merchant_id,
            courier_id: assignedCourierId,
            order_number: orderNumber,
            merchant_order_number: row.external_order_id || null,
            source: 'excel_import',
            import_batch_id: batch.id,
            customer_name: row.customer_name,
            customer_phone: row.customer_phone,
            governorate: row.governorate,
            city_area: row.city_area,
            customer_address: row.customer_address,
            customer_landmark: row.customer_landmark,
            cod_amount: calcCod,
            shipping_fee: calcShipping,
            delivery_date: row.delivery_date,
            delivery_from: row.delivery_from,
            delivery_to: row.delivery_to,
            notes: row.notes,
            status: assignedCourierId ? 'assigned' : 'pending',
            assigned_at: assignedCourierId ? now : null,
            confirmation_token: confirmationToken,
            customer_response_status: 'pending',
            created_at: now,
            updated_at: now,
          }])
          .select()
          .single();

        if (orderErr) {
          await refundShipmentFee(dbClient, companyId, batchFee.charged, 'رد خصم صف استيراد لم يُنشأ');
          rowErrors.push(`صف ${row.row_index}: ${orderErr.message || orderErr.code || 'خطأ غير معروف'}`);
          console.error('[IMPORT] order insert failed for row', row.row_index, orderErr.message || orderErr);
        }
        if (!orderErr && newOrder) {
          createdOrders.push(newOrder);

          if (assignedCourierId) {
            await notifyCourierAssignment(dbClient, companyId, assignedCourierId, newOrder.order_number, newOrder.customer_name);
          }

          // Update row
          await dbClient
            .from('shipment_import_rows')
            .update({
              status: 'imported',
              created_order_id: newOrder.id,
              created_order_number: newOrder.order_number,
              assigned_courier_id: assignedCourierId,
              updated_at: now,
            })
            .eq('id', row.id);

          // Audit Event
          try {
            await dbClient.from('order_events').insert([{
              company_id: companyId,
              order_id: newOrder.id,
              event_type: 'created',
              actor: 'admin',
              actor_name: adminProfile.full_name || 'مدير النظام',
              details: `تم إنشاء الشحنة رقم ${newOrder.order_number} عبر استيراد دفعة Excel (${batch.batch_number})`,
              created_at: now,
            }]);
          } catch (_) {}
        }
      }

      const outcome = importOutcome({ created: createdOrders.length, failed: rowErrors.length, errors: rowErrors });
      if (!outcome.ok) {
        // Nothing was created: keep the batch reviewable and tell the client.
        return res.status(400).json({
          success: false,
          error: outcome.reason,
          rowErrors,
          importedCount: 0,
        });
      }

      // Update Batch Record
      const { data: updatedBatch } = await dbClient
        .from('shipment_import_batches')
        .update({
          status: 'imported',
          reviewed_at: now,
          reviewed_by: adminProfile.full_name || 'مدير النظام',
          approved_at: now,
          imported_rows: (batch.imported_rows || 0) + createdOrders.length,
          auto_assigned: Boolean(autoAssign),
          updated_at: now,
        })
        .eq('id', batchId)
        .select()
        .single();

      return res.json({
        success: true,
        batch: updatedBatch || batch,
        importedCount: createdOrders.length,
        rowErrors,
        warning: outcome.reason || undefined,
        createdOrders,
      });
    } catch (err: any) {
      console.error('API approve-batch exception:', err);
      return res.status(500).json({ success: false, error: err.message || 'حدث خطأ أثناء اعتماد الدفعة' });
    }
  });

  // 6.3 Reject Import Batch
  app.post('/api/admin/import/batch/:batchId/reject', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: adminProfile } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (!adminProfile || adminProfile.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'غير مصرح' });
      }

      const { reason } = req.body;
      const now = new Date().toISOString();

      const { data: updatedBatch, error } = await dbClient
        .from('shipment_import_batches')
        .update({
          status: 'rejected',
          rejection_reason: reason || 'تم رفض الدفعة من قبل إدارة شركة الشحن',
          reviewed_at: now,
          reviewed_by: adminProfile.full_name || 'مدير النظام',
          updated_at: now,
        })
        .eq('id', req.params.batchId)
        .eq('company_id', adminProfile.company_id)
        .select()
        .single();

      if (error) return res.status(400).json({ success: false, error: error.message });

      return res.json({ success: true, batch: updatedBatch });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 6.4 Auto-Assign Batch Orders
  app.post('/api/admin/import/batch/:batchId/auto-assign', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;
      if (!token || !supabaseUrl || !supabaseAnonKey) {
        return res.status(401).json({ success: false, error: 'غير مصرح' });
      }

      const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await callerClient.auth.getUser(token);
      if (!userData?.user) return res.status(401).json({ success: false, error: 'جلسة منتهية' });

      const dbClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: adminProfile } = await dbClient
        .from('profiles')
        .select('*')
        .eq('auth_user_id', userData.user.id)
        .maybeSingle();

      if (!adminProfile || adminProfile.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'غير مصرح' });
      }

      const companyId = adminProfile.company_id;
      const batchId = req.params.batchId;

      // Get Active Couriers
      const { data: couriers } = await dbClient
        .from('couriers')
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active');

      if (!couriers || couriers.length === 0) {
        return res.status(400).json({ success: false, error: 'لا يوجد مناديب متاحين للتعيين التلقائي' });
      }

      // Get unassigned rows with created_order_id
      const { data: rows } = await dbClient
        .from('shipment_import_rows')
        .select('*')
        .eq('batch_id', batchId)
        .eq('company_id', companyId)
        .not('created_order_id', 'is', null)
        .is('assigned_courier_id', null);

      let assignedCount = 0;
      let idx = 0;
      const now = new Date().toISOString();

      for (const row of rows || []) {
        const courier = couriers[idx % couriers.length];
        idx++;

        await dbClient
          .from('orders')
          .update({
            courier_id: courier.id,
            status: 'assigned',
            assigned_at: now,
            updated_at: now,
          })
          .eq('id', row.created_order_id);

        await dbClient
          .from('shipment_import_rows')
          .update({
            assigned_courier_id: courier.id,
            updated_at: now,
          })
          .eq('id', row.id);

        await notifyCourierAssignment(dbClient, companyId, courier.id, row.created_order_number || row.external_order_id || 'شحنة');

        assignedCount++;
      }

      await dbClient
        .from('shipment_import_batches')
        .update({
          auto_assigned: true,
          updated_at: now,
        })
        .eq('id', batchId);

      return res.json({ success: true, assignedCount });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ============================================================================
  // SUPER ADMIN & PLATFORM MANAGEMENT ROUTES
  // ============================================================================
  const getDbClient = (): SupabaseClient | null => {
    if (!supabaseUrl || (!supabaseServiceKey && !supabaseAnonKey)) return null;
    try {
      return createClient(supabaseUrl, supabaseServiceKey || supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } catch {
      return null;
    }
  };

  setupSuperAdminRoutes(app, getDbClient);

  // ============================================================================
  // CATCH-ALL JSON 404 HANDLER FOR ANY UNMATCHED /api/* ROUTE
  // ============================================================================
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      success: false,
      code: 'API_NOT_FOUND',
      error: `المسار غير موجود في الخادم: ${req.method} ${req.originalUrl || req.url}`,
    });
  });

  // ============================================================================
  // GLOBAL JSON ERROR HANDLER FOR /api/*
  // ============================================================================
  app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[DELIXA Server API Error]', err);
    res.status(err.status || 500).json({
      success: false,
      code: err.code || 'INTERNAL_SERVER_ERROR',
      error: err.message || 'حدث خطأ داخلي غير متوقع في الخادم',
    });
  });

  return app;
}
