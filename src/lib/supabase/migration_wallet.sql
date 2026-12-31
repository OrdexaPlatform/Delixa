-- The prepaid wallet: a free period counted from the first shipment, then one
-- pound per shipment taken at creation. Reading, reports and export never
-- depend on the balance.
CREATE TABLE IF NOT EXISTS public.company_wallets (
    company_id UUID PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
    balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
    free_from TIMESTAMP WITH TIME ZONE,
    free_until TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Every movement of money, with the balance on both sides of it, so the
-- company can see where each pound went.
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('topup', 'shipment_fee', 'adjustment')),
    amount NUMERIC(12, 2) NOT NULL,
    balance_before NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    balance_after NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    order_number VARCHAR(100),
    description TEXT,
    created_by VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wallet_transactions_company_idx
    ON public.wallet_transactions (company_id, created_at DESC);

-- Money is read and written through the API only.
ALTER TABLE public.company_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

-- How the company pays once the free period is over: the wallet (a pound a
-- shipment) or one of the three monthly packages. A switch is stored as
-- pending and takes effect with the next month.
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS pricing_mode TEXT NOT NULL DEFAULT 'wallet';
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS package_code TEXT;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS pending_pricing_mode TEXT;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS pending_pricing_from TIMESTAMP WITH TIME ZONE;

-- A payment request is either a subscription renewal or a wallet top-up; the
-- approval route branches on this.
ALTER TABLE public.payment_requests ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'subscription';
