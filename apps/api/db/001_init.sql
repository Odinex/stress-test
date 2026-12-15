-- Zero-PII schema: no inet/cidr columns, no unbounded TEXT on student tables.
-- All string columns are bounded (CHAR/VARCHAR with explicit length).
-- Retention: row-level data expires 24 months after created_at (enforced by purge job).

CREATE TABLE IF NOT EXISTS sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_code_hash CHAR(64) NOT NULL,
  grade_tag         VARCHAR(16) NOT NULL CHECK (grade_tag IN ('grade-7','grade-8','grade-9','grade-10','grade-11','grade-12')),
  failed_attempts   INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0 AND failed_attempts <= 20),
  locked_until      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS anonymous_responses (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id                UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  participant_token         UUID NOT NULL,
  survey_responses          SMALLINT[] NOT NULL DEFAULT '{}',
  branch_path               JSONB NOT NULL DEFAULT '[]',
  skip_events               JSONB NOT NULL DEFAULT '[]',
  sgaic_sha256              CHAR(64),
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at                TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_code_hash ON sessions(session_code_hash);
CREATE INDEX IF NOT EXISTS idx_responses_session ON anonymous_responses(session_id);
CREATE INDEX IF NOT EXISTS idx_responses_expires ON anonymous_responses(expires_at);
