-- Migration to support Excel Import specific fields on orders
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS merchant_order_number VARCHAR(100);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'manual';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS import_batch_id UUID REFERENCES public.shipment_import_batches(id) ON DELETE SET NULL;
