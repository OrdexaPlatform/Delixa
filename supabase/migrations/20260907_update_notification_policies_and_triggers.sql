-- 1. Enforce strict isolation in RLS for notifications
DROP POLICY IF EXISTS "Notifications view policy" ON public.notifications;

CREATE POLICY "Notifications view strict policy"
  ON public.notifications FOR SELECT
  USING (
    company_id = public.get_auth_company_id()
    AND (
      (recipient_role = 'admin' AND public.is_company_admin())
      OR
      (recipient_role = 'courier' AND recipient_courier_id = public.get_auth_courier_id())
    )
  );

-- 2. Create push_subscriptions table for future Web Push
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    courier_id UUID REFERENCES public.couriers(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(endpoint)
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Push subscriptions insert policy"
  ON public.push_subscriptions FOR INSERT
  WITH CHECK (company_id = public.get_auth_company_id());

CREATE POLICY "Push subscriptions view policy"
  ON public.push_subscriptions FOR SELECT
  USING (company_id = public.get_auth_company_id());

CREATE POLICY "Push subscriptions update policy"
  ON public.push_subscriptions FOR UPDATE
  USING (company_id = public.get_auth_company_id());

CREATE POLICY "Push subscriptions delete policy"
  ON public.push_subscriptions FOR DELETE
  USING (company_id = public.get_auth_company_id());

-- 3. Update trg_order_event_notification
CREATE OR REPLACE FUNCTION public.handle_order_event_notification()
RETURNS TRIGGER AS $$
DECLARE
    v_order RECORD;
    v_courier_id UUID;
    v_company_id UUID;
    v_title VARCHAR(255);
    v_message TEXT;
    v_type public.notification_type;
BEGIN
    SELECT * INTO v_order FROM public.orders WHERE id = NEW.order_id;
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    v_company_id := v_order.company_id;
    v_courier_id := v_order.courier_id;
    
    -- Map order event status to notification type and messages
    IF NEW.status = 'delivered' THEN
        v_type := 'delivered'::public.notification_type;
        v_title := 'تم تسليم الشحنة';
        v_message := 'تم تسليم الشحنة رقم ' || v_order.tracking_number || ' بنجاح.';
    ELSIF NEW.status = 'delivery_failed' THEN
        v_type := 'delivery_failed'::public.notification_type;
        v_title := 'تعثر استلام';
        v_message := 'تعثر تسليم الشحنة رقم ' || v_order.tracking_number || ' - ' || COALESCE(NEW.notes, 'بدون ملاحظات');
    ELSIF NEW.status = 'customer_rescheduled' THEN
        v_type := 'customer_rescheduled'::public.notification_type;
        v_title := 'تأجيل تسليم';
        v_message := 'تم تأجيل الشحنة رقم ' || v_order.tracking_number || ' إلى ' || COALESCE(TO_CHAR(v_order.scheduled_date, 'YYYY-MM-DD'), 'تاريخ لاحق');
    ELSIF NEW.status = 'customer_cancelled' THEN
        v_type := 'customer_cancelled'::public.notification_type;
        v_title := 'إلغاء الطلب';
        v_message := 'تم إلغاء الشحنة رقم ' || v_order.tracking_number || ' من قبل العميل.';
    ELSE
        RETURN NEW;
    END IF;

    -- Only insert if it doesn't already exist for this exact order and status within the last 1 minute (Idempotency)
    IF NOT EXISTS (
        SELECT 1 FROM public.notifications
        WHERE company_id = v_company_id
          AND order_id = v_order.id
          AND type = v_type
          AND created_at > NOW() - INTERVAL '1 minute'
    ) THEN
        INSERT INTO public.notifications (
            company_id, recipient_role, type, title, message, order_id, order_number, created_at
        ) VALUES (
            v_company_id, 'admin', v_type, v_title, v_message, v_order.id, v_order.tracking_number, NOW()
        );
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Update trg_order_update_notification for Grouped Notifications logic
CREATE OR REPLACE FUNCTION public.handle_order_update_notification()
RETURNS TRIGGER AS $$
DECLARE
    v_type public.notification_type;
    v_existing_notif RECORD;
    v_count INT;
BEGIN
    -- Handle Courier Assignment (New assignment or changed assignment)
    IF (NEW.courier_id IS NOT NULL AND (OLD.courier_id IS NULL OR OLD.courier_id != NEW.courier_id)) THEN
        v_type := 'order_assigned'::public.notification_type;
        
        -- Check if there's a recent assignment notification for this courier in the last 15 seconds (Bulk assignment grouping)
        SELECT * INTO v_existing_notif 
        FROM public.notifications 
        WHERE company_id = NEW.company_id 
          AND recipient_courier_id = NEW.courier_id 
          AND type = v_type 
          AND created_at > NOW() - INTERVAL '15 seconds'
        ORDER BY created_at DESC 
        LIMIT 1;

        IF FOUND THEN
            -- Extract current count if message matches bulk format, or just increment
            -- For simplicity, we just update the title/message to indicate multiple
            UPDATE public.notifications 
            SET title = 'شحنات جديدة مسندة',
                message = 'تم إسناد مجموعة شحنات جديدة إليك. يرجى مراجعة القائمة.',
                order_id = NULL, -- Remove specific order_id since it's grouped now
                order_number = NULL,
                created_at = NOW(),
                read = false
            WHERE id = v_existing_notif.id;
        ELSE
            -- Notify the courier
            INSERT INTO public.notifications (
                company_id, recipient_role, recipient_courier_id, type, title, message, order_id, order_number, created_at
            ) VALUES (
                NEW.company_id, 'courier', NEW.courier_id, v_type, 'شحنة جديدة مسندة', 'تم إسناد الشحنة رقم ' || NEW.tracking_number || ' إليك.', NEW.id, NEW.tracking_number, NOW()
            );
        END IF;

        -- Admin notification grouped logic
        SELECT * INTO v_existing_notif 
        FROM public.notifications 
        WHERE company_id = NEW.company_id 
          AND recipient_role = 'admin' 
          AND type = v_type 
          AND created_at > NOW() - INTERVAL '15 seconds'
        ORDER BY created_at DESC 
        LIMIT 1;

        IF FOUND THEN
            UPDATE public.notifications 
            SET title = 'إسناد شحنات متعددة',
                message = 'تم إسناد مجموعة شحنات إلى مناديب التوصيل.',
                order_id = NULL,
                order_number = NULL,
                created_at = NOW(),
                read = false
            WHERE id = v_existing_notif.id;
        ELSE
            INSERT INTO public.notifications (
                company_id, recipient_role, type, title, message, order_id, order_number, created_at
            ) VALUES (
                NEW.company_id, 'admin', v_type, 'إسناد شحنة', 'تم إسناد الشحنة رقم ' || NEW.tracking_number || ' إلى مندوب التوصيل.', NEW.id, NEW.tracking_number, NOW()
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
