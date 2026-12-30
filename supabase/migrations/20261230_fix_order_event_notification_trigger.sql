-- handle_order_event_notification() is attached to public.order_events but reads
-- NEW.status / NEW.notes (order_events has neither) and orders.tracking_number /
-- orders.scheduled_date (orders has neither). Every insert into order_events
-- therefore failed with:
--   record "new" has no field "status"
-- which broke the customer tracking RPC, the "link opened" counter and every
-- manual order event. The function now derives the notification from the order
-- row and can never block the event insert.
CREATE OR REPLACE FUNCTION public.handle_order_event_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order RECORD;
    v_title VARCHAR(255);
    v_message TEXT;
    v_type public.notification_type;
BEGIN
    BEGIN
        SELECT * INTO v_order FROM public.orders WHERE id = NEW.order_id;
        IF NOT FOUND THEN
            RETURN NEW;
        END IF;

        IF v_order.status = 'delivered' THEN
            v_type := 'delivered'::public.notification_type;
            v_title := 'تم تسليم الشحنة';
            v_message := 'تم تسليم الشحنة رقم ' || COALESCE(v_order.order_number, '') || ' للعميل بنجاح.';
        ELSIF v_order.status = 'delivery_failed' THEN
            v_type := 'delivery_failed'::public.notification_type;
            v_title := 'تعثر استلام';
            v_message := 'تعثر تسليم الشحنة رقم ' || COALESCE(v_order.order_number, '');
        ELSIF v_order.customer_response_status = 'reschedule_requested' THEN
            v_type := 'customer_rescheduled'::public.notification_type;
            v_title := 'تأجيل تسليم';
            v_message := 'تم تأجيل تسليم الشحنة رقم ' || COALESCE(v_order.order_number, '') || ' إلى تاريخ ' || COALESCE(TO_CHAR(v_order.delivery_date, 'YYYY-MM-DD'), '');
        ELSIF v_order.customer_response_status = 'cancelled' THEN
            v_type := 'customer_cancelled'::public.notification_type;
            v_title := 'إلغاء الطلب';
            v_message := 'تم إلغاء الشحنة رقم ' || COALESCE(v_order.order_number, '') || ' من قبل العميل.';
        ELSE
            RETURN NEW;
        END IF;

        INSERT INTO public.notifications (company_id, recipient_role, type, title, message, order_id, order_number)
        VALUES (v_order.company_id, 'admin', v_type, v_title, v_message, v_order.id, v_order.order_number);
    EXCEPTION WHEN OTHERS THEN
        -- An audit event must never be lost because a notification failed.
        NULL;
    END;
    RETURN NEW;
END;
$$;
