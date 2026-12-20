-- =============================================================================
-- COSMOS SC5 (Climate & Space Data Explorer)
-- Optional Supabase PostgreSQL Schema + Row Level Security (RLS) Migration
--
-- NOTE: The live AI Studio deployment currently uses Cloud SQL (PostgreSQL)
-- with Drizzle ORM (src/db/schema.ts) and Firebase Authentication.
-- Run this migration ONLY if connecting an external Supabase project.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles table linked to Supabase Auth users
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT DEFAULT 'Commander Cadet',
  photo_url TEXT DEFAULT '',
  division TEXT DEFAULT 'ASTRO_EXPLORATION',
  sector TEXT DEFAULT 'SECTOR_07_ORION',
  quote TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Saved Cosmic Builder systems
CREATE TABLE IF NOT EXISTS public.cosmos_systems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  system_id TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  pages_data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Learning & Knowledge Quest progress
CREATE TABLE IF NOT EXISTS public.user_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  high_score INTEGER NOT NULL DEFAULT 0 CHECK (high_score >= 0),
  completed_missions JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Bookmarked Climate & Space datasets with provenance metadata
CREATE TABLE IF NOT EXISTS public.dataset_bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  dataset_key TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  domain TEXT NOT NULL CHECK (domain IN ('climate', 'earth', 'space', 'physics', 'chemistry', 'biology', 'math')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, dataset_key)
);

-- 5. Saved AI Science Interpreter / Research Assistant summaries
CREATE TABLE IF NOT EXISTS public.ai_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  module TEXT NOT NULL CHECK (module IN ('interpreter', 'research')),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  source_name TEXT NOT NULL,
  source_url TEXT,
  explanation_markdown TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast per-user queries
CREATE INDEX IF NOT EXISTS idx_cosmos_systems_user_id ON public.cosmos_systems(user_id);
CREATE INDEX IF NOT EXISTS idx_dataset_bookmarks_user_id ON public.dataset_bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_analyses_user_id ON public.ai_analyses(user_id);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Every table restricts read/write/delete strictly to its authenticated owner.
-- =============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cosmos_systems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dataset_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analyses ENABLE ROW LEVEL SECURITY;

-- users policies
CREATE POLICY "Users can read own profile"
  ON public.users FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON public.users FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- cosmos_systems policies
CREATE POLICY "Users can read own cosmos systems"
  ON public.cosmos_systems FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own cosmos systems"
  ON public.cosmos_systems FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own cosmos systems"
  ON public.cosmos_systems FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own cosmos systems"
  ON public.cosmos_systems FOR DELETE
  USING (auth.uid() = user_id);

-- user_progress policies
CREATE POLICY "Users can read own progress"
  ON public.user_progress FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own progress"
  ON public.user_progress FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own progress"
  ON public.user_progress FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- dataset_bookmarks policies
CREATE POLICY "Users can read own dataset bookmarks"
  ON public.dataset_bookmarks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own dataset bookmarks"
  ON public.dataset_bookmarks FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own dataset bookmarks"
  ON public.dataset_bookmarks FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own dataset bookmarks"
  ON public.dataset_bookmarks FOR DELETE
  USING (auth.uid() = user_id);

-- ai_analyses policies
CREATE POLICY "Users can read own AI analyses"
  ON public.ai_analyses FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own AI analyses"
  ON public.ai_analyses FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own AI analyses"
  ON public.ai_analyses FOR DELETE
  USING (auth.uid() = user_id);
