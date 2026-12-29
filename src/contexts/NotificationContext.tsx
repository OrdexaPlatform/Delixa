import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { db } from '../lib/db';
import { AppNotification } from '../types';
import { urlBase64ToUint8Array } from '../utils/push';
import { VAPID_PUBLIC_KEY } from '../config/vapid';

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  requestPushPermission: () => Promise<void>;
  hasPushPermission: boolean | null;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session, adminSession, courierSession } = useAuth();
  const { showToast } = useToast();
  
  const companyId = session?.company?.id;
  const userRole = session?.profile?.role;
  const currentCourierId = courierSession?.courier?.id;

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [hasPushPermission, setHasPushPermission] = useState<boolean | null>(
    'Notification' in window ? Notification.permission === 'granted' : null
  );

  const fetchNotifications = async () => {
    if (!companyId) return;
    try {
      const data = await db.getNotifications(companyId, { role: userRole as any, courierId: currentCourierId });
      setNotifications(data);
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  useEffect(() => {
    if (companyId) {
      fetchNotifications();
    } else {
      setNotifications([]);
    }
  }, [companyId, userRole, currentCourierId, adminSession?.user?.id]);

  useEffect(() => {
    if (!companyId) return;

    let filter = `company_id=eq.${companyId}`;

    const subscription = supabase
      .channel('notifications_channel_' + companyId)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter },
        (payload) => {
          const newNotif = payload.new as AppNotification;
          
          if (newNotif.company_id !== companyId) return;
          
          if (userRole === 'courier') {
            if (newNotif.recipient_courier_id !== currentCourierId) return;
          } else {
            if (newNotif.recipient_role !== userRole && newNotif.recipient_role !== 'all' && newNotif.recipient_role) return;
            if (newNotif.recipient_courier_id) return;
          }

          setNotifications((prev) => {
            if (prev.some(n => n.id === newNotif.id)) return prev;
            return [newNotif, ...prev];
          });
          
          // Toast
          showToast('success', newNotif.title, newNotif.message);

          // Browser Notification
          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(newNotif.title, {
                body: newNotif.message,
                icon: '/icon-192x192.png',
              });
            } catch (e) {
              console.error('Failed to show browser notification:', e);
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notifications', filter },
        (payload) => {
          const updatedNotif = payload.new as AppNotification;
          setNotifications((prev) => prev.map(n => n.id === updatedNotif.id ? updatedNotif : n));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [companyId, userRole, currentCourierId]);

  const markAsRead = async (id: string) => {
    if (!companyId) return;
    setNotifications((prev) => prev.map(n => n.id === id ? { ...n, read: true, is_read: true } : n));
    try {
      await db.markNotificationAsRead(companyId, id);
    } catch (error) {
      console.error('Error marking as read:', error);
      fetchNotifications();
    }
  };

  const markAllAsRead = async () => {
    if (!companyId) return;
    setNotifications((prev) => prev.map(n => ({ ...n, read: true, is_read: true })));
    try {
      await db.markAllNotificationsAsRead(companyId, { role: userRole as any, courierId: currentCourierId });
    } catch (error) {
      console.error('Error marking all as read:', error);
      fetchNotifications();
    }
  };

  const requestPushPermission = async () => {
    if ('Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window) {
      try {
        const permission = await Notification.requestPermission();
        setHasPushPermission(permission === 'granted');

        if (permission === 'granted') {
          const registration = await navigator.serviceWorker.ready;
          
          // Get VAPID Key from environment variables (client side safe public key)
          const publicVapidKey = VAPID_PUBLIC_KEY;
          
          if (!publicVapidKey) {
            console.error('VITE_VAPID_PUBLIC_KEY is not set in environment.');
            return;
          }

          let subscription = await registration.pushManager.getSubscription();

          if (!subscription) {
            subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(publicVapidKey)
            });
          }

          // Save subscription to the database
          if (session?.user?.id && companyId) {
            const subData = JSON.parse(JSON.stringify(subscription));
            await supabase.from('push_subscriptions').upsert({
              company_id: companyId,
              auth_user_id: session.user.id,
              courier_id: currentCourierId || null,
              endpoint: subscription.endpoint,
              p256dh: subData.keys.p256dh,
              auth: subData.keys.auth
            }, { onConflict: 'endpoint' });
            
            showToast('success', 'تم التفعيل', 'تم تفعيل إشعارات DELIXA بنجاح.');
          }
        }
      } catch (error) {
        console.error('Error requesting notification permission or subscribing:', error);
      }
    } else {
      showToast('error', 'غير مدعوم', 'متصفحك لا يدعم إشعارات الويب.');
    }
  };

  const unreadCount = notifications.filter(n => !(n.read || n.is_read)).length;

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, fetchNotifications, markAsRead, markAllAsRead, requestPushPermission, hasPushPermission }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
