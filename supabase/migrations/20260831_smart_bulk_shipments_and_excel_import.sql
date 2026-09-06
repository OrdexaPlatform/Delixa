-- ============================================================================
-- DELIXA SMART BULK SHIPMENTS & EXCEL IMPORT SYSTEM
-- Multi-Tenant Schema, Constraints & RLS Policies
-- ============================================================================

-- 1. Table: shipment_import_batches
CREATE TABLE IF NOT EXISTS public.shipment_import_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    merchant_id UUID NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
    batch_number VARCHAR(64) NOT NULL,
    uploaded_by_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    uploaded_by_name VARCHAR(255) NOT NULL DEFAULT 'مدير النظام',
    uploaded_by_role VARCHAR(32) NOT NULL DEFAULT 'admin',
    filename VARCHAR(255) NOT NULL,
    file_size_bytes BIGINT DEFAULT 0,
    total_rows INTEGER NOT NULL DEFAULT 0,
    valid_rows INTEGER NOT NULL DEFAULT 0,
    warning_rows INTEGER NOT NULL DEFAULT 0,
    error_rows INTEGER NOT NULL DEFAULT 0,
    duplicate_rows INTEGER NOT NULL DEFAULT 0,
    imported_rows INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'under_review', -- 'draft', 'uploaded', 'under_review', 'approved', 'imported', 'partially_imported', 'assigned', 'completed', 'rejected', 'failed', 'cancelled'
    submitted_at TIMESTAMPTZ DEFAULT now(),
    reviewed_at TIMESTAMPTZ,
    reviewed_by VARCHAR(255),
    approved_at TIMESTAMPTZ,
    rejection_reason TEXT,
    mapping_used JSONB DEFAULT '{}'::jsonb,
    auto_assigned BOOLEAN DEFAULT false,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Table: shipment_import_rows
CREATE TABLE IF NOT EXISTS public.shipment_import_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES public.shipment_import_batches(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    merchant_id UUID NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
    row_index INTEGER NOT NULL,
    external_order_id VARCHAR(128),
    customer_name VARCHAR(255) NOT NULL,
    customer_phone VARCHAR(32) NOT NULL,
    alternative_phone VARCHAR(32),
    governorate VARCHAR(128) NOT NULL DEFAULT 'القاهرة (Cairo)',
    city_area VARCHAR(128) NOT NULL DEFAULT 'مدينة نصر',
    customer_address TEXT NOT NULL,
    customer_landmark TEXT,
    cod_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    shipping_fee NUMERIC(12, 2) DEFAULT 0,
    delivery_date DATE NOT NULL DEFAULT CURRENT_DATE,
    delivery_from VARCHAR(16) NOT NULL DEFAULT '10:00',
    delivery_to VARCHAR(16) NOT NULL DEFAULT '18:00',
    notes TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'valid', -- 'valid', 'warning', 'error', 'imported', 'skipped'
    validation_errors JSONB DEFAULT '[]'::jsonb,
    validation_warnings JSONB DEFAULT '[]'::jsonb,
    is_duplicate BOOLEAN DEFAULT false,
    duplicate_reason TEXT,
    created_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    created_order_number VARCHAR(64),
    assigned_courier_id UUID REFERENCES public.couriers(id) ON DELETE SET NULL,
    raw_data JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Table: merchant_import_mappings
CREATE TABLE IF NOT EXISTS public.merchant_import_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    merchant_id UUID NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
    mapping_name VARCHAR(128) NOT NULL DEFAULT 'النموذج الافتراضي',
    column_mapping JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_default BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_merchant_default_mapping UNIQUE (company_id, merchant_id, mapping_name)
);

-- 4. Indexes for high performance querying
CREATE INDEX IF NOT EXISTS idx_import_batches_company ON public.shipment_import_batches(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_import_batches_merchant ON public.shipment_import_batches(merchant_id);
CREATE INDEX IF NOT EXISTS idx_import_batches_status ON public.shipment_import_batches(status);
CREATE INDEX IF NOT EXISTS idx_import_rows_batch ON public.shipment_import_rows(batch_id, row_index ASC);
CREATE INDEX IF NOT EXISTS idx_import_rows_company ON public.shipment_import_rows(company_id);
CREATE INDEX IF NOT EXISTS idx_import_rows_status ON public.shipment_import_rows(status);
CREATE INDEX IF NOT EXISTS idx_import_mappings_merchant ON public.merchant_import_mappings(company_id, merchant_id);

-- 5. Row Level Security (RLS) Policies
ALTER TABLE public.shipment_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_import_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchant_import_mappings ENABLE ROW LEVEL SECURITY;

-- Batches policy for company admins
CREATE POLICY "Company admins have full access to import batches"
    ON public.shipment_import_batches
    FOR ALL
    USING (
        auth.uid() IN (
            SELECT auth_user_id FROM public.profiles 
            WHERE company_id = shipment_import_batches.company_id 
            AND role = 'admin'
        )
    );

-- Rows policy for company admins
CREATE POLICY "Company admins have full access to import rows"
    ON public.shipment_import_rows
    FOR ALL
    USING (
        auth.uid() IN (
            SELECT auth_user_id FROM public.profiles 
            WHERE company_id = shipment_import_rows.company_id 
            AND role = 'admin'
        )
    );

-- Mappings policy for company admins
CREATE POLICY "Company admins have full access to import mappings"
    ON public.merchant_import_mappings
    FOR ALL
    USING (
        auth.uid() IN (
            SELECT auth_user_id FROM public.profiles 
            WHERE company_id = merchant_import_mappings.company_id 
            AND role = 'admin'
        )
    );
