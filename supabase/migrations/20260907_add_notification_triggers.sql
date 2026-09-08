-- Create trigger function for order_events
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
    -- Get order details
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
        v_message := 'تم تسليم الشحنة رقم ' || v_order.tracking_number || ' للعميل بنجاح.';
    ELSIF NEW.status = 'delivery_failed' THEN
        v_type := 'delivery_failed'::public.notification_type;
        v_title := 'تعثر استلام';
        v_message := 'تعثر تسليم الشحنة رقم ' || v_order.tracking_number || ' - ' || COALESCE(NEW.notes, 'بدون ملاحظات');
    ELSIF NEW.status = 'customer_rescheduled' THEN
        v_type := 'customer_rescheduled'::public.notification_type;
        v_title := 'تأجيل تسليم';
        v_message := 'تم تأجيل تسليم الشحنة رقم ' || v_order.tracking_number || ' إلى تاريخ ' || TO_CHAR(v_order.scheduled_date, 'YYYY-MM-DD');
    ELSIF NEW.status = 'customer_cancelled' THEN
        v_type := 'customer_cancelled'::public.notification_type;
        v_title := 'إلغاء الطلب';
        v_message := 'تم إلغاء الشحنة رقم ' || v_order.tracking_number || ' من قبل العميل.';
    ELSE
        -- Don't generate notification for every small event to avoid spam, or do we?
        -- We just return for now if it's not a major event
        RETURN NEW;
    END IF;

    -- Create notification for Admin/Company Employees
    INSERT INTO public.notifications (
        company_id, recipient_role, type, title, message, order_id, order_number, created_at
    ) VALUES (
        v_company_id, 'admin', v_type, v_title, v_message, v_order.id, v_order.tracking_number, NOW()
    );

    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error in handle_order_event_notification: %', SQLERRM;
        RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_order_event_notification ON public.order_events;
CREATE TRIGGER trg_order_event_notification
AFTER INSERT ON public.order_events
FOR EACH ROW
EXECUTE FUNCTION public.handle_order_event_notification();

-- Create trigger function for order updates (assignments, status changes)
CREATE OR REPLACE FUNCTION public.handle_order_update_notification()
RETURNS TRIGGER AS $$
DECLARE
    v_title VARCHAR(255);
    v_message TEXT;
    v_type public.notification_type;
BEGIN
    -- Handle Courier Assignment
    IF (NEW.courier_id IS NOT NULL AND (OLD.courier_id IS NULL OR OLD.courier_id != NEW.courier_id)) THEN
        v_type := 'order_assigned'::public.notification_type;
        v_title := 'شحنة جديدة مسندة';
        v_message := 'تم إسناد الشحنة رقم ' || NEW.tracking_number || ' إليك.';
        
        -- Notify the new courier
        INSERT INTO public.notifications (
            company_id, recipient_role, recipient_courier_id, type, title, message, order_id, order_number, created_at
        ) VALUES (
            NEW.company_id, 'courier', NEW.courier_id, v_type, v_title, v_message, NEW.id, NEW.tracking_number, NOW()
        );
        
        -- Also notify admin
        INSERT INTO public.notifications (
            company_id, recipient_role, type, title, message, order_id, order_number, created_at
        ) VALUES (
            NEW.company_id, 'admin', v_type, 'إسناد شحنة', 'تم إسناد الشحنة رقم ' || NEW.tracking_number || ' إلى مندوب التوصيل.', NEW.id, NEW.tracking_number, NOW()
        );
    END IF;

    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error in handle_order_update_notification: %', SQLERRM;
        RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_order_update_notification ON public.orders;
CREATE TRIGGER trg_order_update_notification
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.handle_order_update_notification();
