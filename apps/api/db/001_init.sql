-- Zero-PII schema: no inet/cidr columns, no unbounded TEXT on student tables.
-- Retention: row-level data expires 24 months after created_at (enforced by purge job).

CREATE TABLE IF NOT EXISTS sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_code_hash TEXT NOT NULL,
  grade_tag         TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS anonymous_responses (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id                UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  participant_token         TEXT NOT NULL,
  survey_responses          SMALLINT[] NOT NULL DEFAULT '{}',
  branch_path               JSONB NOT NULL DEFAULT '[]',
  skip_events               JSONB NOT NULL DEFAULT '[]',
  sgaic_sha256              TEXT,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at                TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_code_hash ON sessions(session_code_hash);
CREATE INDEX IF NOT EXISTS idx_responses_session ON anonymous_responses(session_id);
CREATE INDEX IF NOT EXISTS idx_responses_expires ON anonymous_responses(expires_at);
