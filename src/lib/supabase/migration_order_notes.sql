-- Migration: Add Order Notes

CREATE TABLE IF NOT EXISTS public.order_notes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    author_id UUID,
    author_type VARCHAR(50) NOT NULL, -- 'admin', 'courier', 'system'
    author_name VARCHAR(255),
    text TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Add 'note_added' to order_event_type if it doesn't exist
ALTER TYPE order_event_type ADD VALUE IF NOT EXISTS 'note_added';


ALTER TABLE public.order_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Order notes view"
  ON public.order_notes FOR SELECT
  USING (company_id = public.get_auth_company_id() OR auth.uid() IS NULL);

CREATE POLICY "Order notes insert"
  ON public.order_notes FOR INSERT
  WITH CHECK (true);
