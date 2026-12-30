import { supabase } from './supabase';

const VISITOR_KEY = 'delixa_visitor_id';

/** Stable per-device id so ten visits from one device count as one visitor. */
export const getVisitorId = (): string => {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const fresh = (crypto as any)?.randomUUID
      ? crypto.randomUUID()
      : `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_KEY, fresh);
    return fresh;
  } catch {
    return `v-${Date.now()}`;
  }
};

export const trackPageView = async (path: string) => {
  try {
    await supabase.from('page_views').insert([{ visitor_id: getVisitorId(), path }]);
  } catch {
    /* tracking must never break a page */
  }
};

export const trackVideoPlay = async (slug: string) => {
  try {
    await supabase.from('video_views').insert([{ video_slug: slug, visitor_id: getVisitorId() }]);
  } catch {
    /* tracking must never break a page */
  }
};
