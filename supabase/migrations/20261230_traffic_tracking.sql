-- Real traffic and video play tracking (Rabeea, 2026-12-30).
-- Numbers on the analytics page must come from these rows, never estimated.

CREATE TABLE IF NOT EXISTS public.page_views (
  id BIGSERIAL PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  path TEXT NOT NULL,
  ts TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS page_views_ts_idx ON public.page_views (ts);
CREATE INDEX IF NOT EXISTS page_views_visitor_idx ON public.page_views (visitor_id);

CREATE TABLE IF NOT EXISTS public.video_views (
  id BIGSERIAL PRIMARY KEY,
  video_slug TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  ts TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS video_views_ts_idx ON public.video_views (ts);
CREATE INDEX IF NOT EXISTS video_views_slug_idx ON public.video_views (video_slug);

ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS page_views_insert_any ON public.page_views;
CREATE POLICY page_views_insert_any ON public.page_views FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS video_views_insert_any ON public.video_views;
CREATE POLICY video_views_insert_any ON public.video_views FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS page_views_select_admin ON public.page_views;
CREATE POLICY page_views_select_admin ON public.page_views FOR SELECT TO authenticated USING (false);

DROP POLICY IF EXISTS video_views_select_admin ON public.video_views;
CREATE POLICY video_views_select_admin ON public.video_views FOR SELECT TO authenticated USING (false);

NOTIFY pgrst, 'reload schema';
