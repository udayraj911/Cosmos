-- COSMOS Phase 4: Versioned legal consent tracking (Cloud SQL PostgreSQL)
-- Matches Drizzle schema definition in src/db/schema.ts.

CREATE TABLE IF NOT EXISTS "user_consents" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("uid"),
  "document_type" text NOT NULL,
  "document_version" text NOT NULL,
  "accepted_at" timestamp DEFAULT now() NOT NULL,
  "source" text DEFAULT 'web_app' NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_user_consents_user_id" ON "user_consents" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_user_consents_doc_type" ON "user_consents" ("user_id", "document_type", "accepted_at" DESC);
