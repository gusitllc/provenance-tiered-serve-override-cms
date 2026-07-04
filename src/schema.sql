-- schema.sql — illustrative DDL for the Provenance-Tiered Serve-Override CMS.
-- Clean-room; names illustrative. Postgres-flavored but portable in spirit.
-- License: AGPL-3.0-or-later + commercial (gus@gusit.de). (c) 2026 Gus IT LLC.

-- Provenance enum: the single value that selects the write-time sanitization
-- policy AND the serve-time CSP tier.
--   admin_ui | external_api | ai_agent  -> untrusted (sanitize-on-write + CSP)
--   migration                          -> byte-trusted (verbatim, no added CSP)
CREATE TABLE pages (
  id            TEXT PRIMARY KEY,
  user_id       TEXT,
  slug          TEXT NOT NULL,             -- page PATH without locale prefix
  locale        TEXT NOT NULL DEFAULT 'en',
  audience      TEXT NOT NULL DEFAULT 'external',  -- external | internal
  title         TEXT,
  content       TEXT,                      -- originally submitted bytes
  served_html   TEXT,                      -- SERVED column: sanitized OR byte-copied
  status        TEXT NOT NULL DEFAULT 'draft',     -- draft | published
  published     BOOLEAN NOT NULL DEFAULT FALSE,    -- legacy, synced to status
  source        TEXT NOT NULL DEFAULT 'admin_ui',  -- provenance enum (see above)
  content_type  TEXT NOT NULL DEFAULT 'text/html',
  checksum      TEXT,                      -- SHA-256 of served_html
  metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order    INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pages_source_chk
    CHECK (source IN ('admin_ui', 'external_api', 'ai_agent', 'migration')),
  CONSTRAINT pages_status_chk
    CHECK (status IN ('draft', 'published')),
  CONSTRAINT pages_slug_locale_uk UNIQUE (slug, locale)
);

-- The single hot read: published row for (slug, locale, audience).
CREATE INDEX pages_resolve_idx ON pages (slug, locale, audience, status);

-- Append-only version audit. Rollback appends forward; history is never rewritten.
CREATE TABLE page_versions (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  page_id       TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  version       INT NOT NULL,
  slug          TEXT NOT NULL,
  locale        TEXT NOT NULL,
  audience      TEXT NOT NULL,
  status        TEXT NOT NULL,
  content       TEXT,
  served_html   TEXT,
  source        TEXT NOT NULL,
  created_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT page_versions_uk UNIQUE (page_id, version)
);

CREATE INDEX page_versions_page_idx ON page_versions (page_id, version DESC);
