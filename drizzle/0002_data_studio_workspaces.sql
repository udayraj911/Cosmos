-- COSMOS Phase 8: Data Studio Saved Workspaces (Cloud SQL PostgreSQL)
-- Matches Drizzle schema definition in src/db/schema.ts.

CREATE TABLE IF NOT EXISTS "studio_workspaces" (
  "id" serial PRIMARY KEY NOT NULL,
  "workspace_id" text NOT NULL UNIQUE,
  "user_id" text NOT NULL REFERENCES "users"("uid"),
  "title" text NOT NULL,
  "dataset_id" text NOT NULL,
  "compare_id" text DEFAULT '',
  "chart_type" text DEFAULT 'line' NOT NULL,
  "selected_variable" text DEFAULT '',
  "selected_unit" text DEFAULT '',
  "aggregation" text DEFAULT 'raw' NOT NULL,
  "start_date" text DEFAULT '',
  "end_date" text DEFAULT '',
  "normalize_comparison" integer DEFAULT 1 NOT NULL,
  "show_trendline" integer DEFAULT 1 NOT NULL,
  "show_anomalies" integer DEFAULT 1 NOT NULL,
  "notes" text DEFAULT '' NOT NULL,
  "config_json" text DEFAULT '{}' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_studio_workspaces_user_id" ON "studio_workspaces" ("user_id", "updated_at" DESC);
