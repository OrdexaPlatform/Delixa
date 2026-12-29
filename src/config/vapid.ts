/**
 * VAPID public key used to create Web Push subscriptions.
 * A public VAPID key is not a secret: it ships to every client inside the bundle.
 * VITE_VAPID_PUBLIC_KEY (build env) wins when present.
 */
export const VAPID_PUBLIC_KEY: string =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ||
  'BMfSZMUnMzXEZtcw3drSTQNi9n8kJ3FY7-x1TpXrexJs5VtwOgYIPCB1SRT7fDblqk60-y3ANmk1LbtGNt4iqA8';
