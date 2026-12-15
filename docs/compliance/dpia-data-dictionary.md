# DPIA Data Dictionary

_Auto-generated from `packages/schemas` zod definitions. Do not edit by hand._

## Schemas

### packages/schemas/src/helpline.ts

- `HelplineChannelTypeSchema` — strict zod schema (rejects unknown keys)
- `HelplineAvailabilitySchema` — strict zod schema (rejects unknown keys)
- `HelplineEntrySchema` — strict zod schema (rejects unknown keys)
- `HelplineConfigSchema` — strict zod schema (rejects unknown keys)

### packages/schemas/src/scenario.ts

- `FiveRTagSchema` — strict zod schema (rejects unknown keys)
- `MediaRefSchema` — strict zod schema (rejects unknown keys)
- `ChoiceSchema` — strict zod schema (rejects unknown keys)
- `ScenarioNodeSchema` — strict zod schema (rejects unknown keys)
- `ScenarioGraphSchema` — strict zod schema (rejects unknown keys)

### packages/schemas/src/session.ts

- `SessionJoinRequestSchema` — strict zod schema (rejects unknown keys)
- `CohortGradeSchema` — strict zod schema (rejects unknown keys)
- `SessionCreateRequestSchema` — strict zod schema (rejects unknown keys)

### packages/schemas/src/telemetry.ts

- `LikertValueSchema` — strict zod schema (rejects unknown keys)
- `SurveyResponseSchema` — strict zod schema (rejects unknown keys)
- `BranchStepSchema` — strict zod schema (rejects unknown keys)
- `SkipEventSchema` — strict zod schema (rejects unknown keys)
- `TelemetryPayloadSchema` — strict zod schema (rejects unknown keys)
- `TelemetryRequestSchema` — strict zod schema (rejects unknown keys)

## Data Retention

| Data category | Retention | After expiry |
|---|---|---|
| Anonymous session vectors | 24 months from `created_at` | Aggregate statistics only |
| SGAIC SHA-256 hashes | 24 months | Purged (automated purge job) |
| Session records | Until `expires_at` (max 240 min) | Deleted |

## Zero-PII Guarantees

- No `inet`/`cidr` columns in any table
- No unbounded `TEXT` on student-facing tables
- No cookies, no device fingerprints, no raw IPs in logs
- Edge proxy consumes IPs in volatile memory for rate limiting only
- Cohort k-anonymity: aggregates suppressed when k < 5
