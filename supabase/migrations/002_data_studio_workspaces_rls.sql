-- =============================================================================
-- COSMOS Phase 8: Data Studio Saved Workspaces
-- Optional Supabase PostgreSQL Schema + Row Level Security (RLS) Parity Migration
--
-- NOTE: The live deployment persists in Cloud SQL (PostgreSQL) with Drizzle ORM
-- (src/db/schema.ts) and Firebase Authentication. Apply this migration only if
-- connecting an external Supabase project.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.studio_workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  dataset_id TEXT NOT NULL CHECK (char_length(dataset_id) BETWEEN 1 AND 120),
  compare_id TEXT DEFAULT '',
  chart_type TEXT NOT NULL DEFAULT 'line',
  selected_variable TEXT DEFAULT '',
  selected_unit TEXT DEFAULT '',
  aggregation TEXT NOT NULL DEFAULT 'raw',
  start_date TEXT DEFAULT '',
  end_date TEXT DEFAULT '',
  normalize_comparison BOOLEAN NOT NULL DEFAULT true,
  show_trendline BOOLEAN NOT NULL DEFAULT true,
  show_anomalies BOOLEAN NOT NULL DEFAULT true,
  notes TEXT NOT NULL DEFAULT '',
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_studio_workspaces_user_id
  ON public.studio_workspaces(user_id, updated_at DESC);

ALTER TABLE public.studio_workspaces ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own studio workspaces"
  ON public.studio_workspaces FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own studio workspaces"
  ON public.studio_workspaces FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own studio workspaces"
  ON public.studio_workspaces FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own studio workspaces"
  ON public.studio_workspaces FOR DELETE
  USING (auth.uid() = user_id);
