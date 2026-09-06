-- ==============================================================================
-- DELIXA SUPER ADMIN & PLATFORM MANAGEMENT SCHEMA MIGRATION
-- Multi-Tenant Platform Level Infrastructure (Safe & Idempotent)
-- ==============================================================================

-- 1. Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Ensure Required Columns in existing companies table
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'active';
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS plan_code VARCHAR(100) DEFAULT 'growth';
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS plan_name VARCHAR(255) DEFAULT 'باقة النمو (Growth)';
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS subscription_start_date DATE DEFAULT CURRENT_DATE;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS subscription_end_date DATE DEFAULT (CURRENT_DATE + INTERVAL '30 days');
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS is_trial BOOLEAN DEFAULT false;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS max_orders INTEGER DEFAULT 1000;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS max_couriers INTEGER DEFAULT 10;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS max_merchants INTEGER DEFAULT 50;

-- 3. PLATFORM ADMINS TABLE (Super Admin & Platform Staff)
CREATE TABLE IF NOT EXISTS public.platform_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(50),
    role VARCHAR(50) NOT NULL DEFAULT 'super_admin',
    permissions JSONB NOT NULL DEFAULT '["*"]'::jsonb,
    status VARCHAR(50) DEFAULT 'active',
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- 4. PLATFORM SESSIONS (For reliable Super Admin authentication)
CREATE TABLE IF NOT EXISTS public.platform_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID REFERENCES public.platform_admins(id) ON DELETE CASCADE,
    token VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    ip_address VARCHAR(100),
    user_agent VARCHAR(255),
    is_online BOOLEAN DEFAULT true,
    last_active TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- 5. PLATFORM SUBSCRIPTION PLANS (For SaaS Management)
CREATE TABLE IF NOT EXISTS public.platform_subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    code VARCHAR(100) UNIQUE NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'EGP',
    billing_cycle VARCHAR(50) DEFAULT 'monthly',
    trial_days INTEGER DEFAULT 14,
    order_limit INTEGER DEFAULT 1000,
    courier_limit INTEGER DEFAULT 10,
    merchant_limit INTEGER DEFAULT 50,
    features JSONB DEFAULT '[]'::jsonb,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- 6. PLATFORM SUBSCRIPTIONS (History of Subscriptions)
CREATE TABLE IF NOT EXISTS public.platform_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    plan_code VARCHAR(100) NOT NULL,
    plan_name VARCHAR(255) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(50) DEFAULT 'active',
    price NUMERIC(10, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'EGP',
    is_trial BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- 7. PLATFORM PAYMENTS (SaaS Invoices/Payments from Companies)
CREATE TABLE IF NOT EXISTS public.platform_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_number VARCHAR(100) UNIQUE NOT NULL,
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    plan_name VARCHAR(255),
    amount NUMERIC(10, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'EGP',
    status VARCHAR(50) DEFAULT 'completed',
    payment_method VARCHAR(100) DEFAULT 'bank_transfer',
    transaction_id VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- 8. PLATFORM ACTIVITY LOGS (Audit Trail)
CREATE TABLE IF NOT EXISTS public.platform_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID REFERENCES public.platform_admins(id) ON DELETE SET NULL,
    admin_name VARCHAR(255),
    actor VARCHAR(255),
    action VARCHAR(255) NOT NULL,
    target_type VARCHAR(100),
    target_id UUID,
    company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
    details TEXT,
    metadata JSONB,
    meta JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- 9. PLATFORM SETTINGS (Global Configuration)
CREATE TABLE IF NOT EXISTS public.platform_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key VARCHAR(255) UNIQUE NOT NULL,
    value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Ensure RLS is disabled for platform backend usage
ALTER TABLE public.platform_admins DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_subscription_plans DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_subscriptions DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_payments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_activity_logs DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings DISABLE ROW LEVEL SECURITY;

-- Reload Schema Cache
NOTIFY pgrst, 'reload schema';
