# AGENTS.md — Engineering & Zero-PII Guardrails („Какво би направил?“)

You are working on **„Какво би направил?“**, a trauma-informed digital bystander prevention platform for adolescents (14–18), classroom facilitators, and parents in Bulgaria. Every PR must strictly obey the architectural, legal (GDPR/DPIA), and pedagogical constraints below.

## 1. Non-Negotiable Zero-PII & Zero-CSAM Architecture
- **Zero Uploads / Zero Free Text:** Never add file/image upload endpoints (`multipart/form-data` must return `415`), student-to-student chat, AI chatbots, or custom incident-reporting forms. Real-world distress routes strictly to **116 111** and **124 123** via versioned JSON config (`helplines.*.json`).
- **Strict Schemas:** Every `z.object(...)` in `packages/schemas` MUST end with `.strict()`. Never use unbounded `z.string()` in student or telemetry payloads (use enums, bounded `.max(...)`, regexes, or numeric vectors). Run `pnpm exec tsx scripts/generate-data-dictionary.ts` whenever schemas change.
- **Database Hygiene:** Student-facing PostgreSQL tables (`sessions`, `anonymous_responses`, etc.) must NEVER use `inet`, `cidr`, or unbounded `TEXT` columns. Use `UUID`, `SMALLINT[]`, `CHAR(64)` for salted `SHA-256` hashes, bounded `VARCHAR(N)` with `CHECK` constraints, and mandatory `expires_at` columns (24-month retention rule).
- **Edge IP Termination & Log Hygiene:** Client IPs are consumed ONLY in Nginx volatile shared memory (`limit_req_zone`) for NAT-aware rate limiting. Nginx MUST strip `X-Forwarded-For`, `X-Real-IP`, `Forwarded`, `Via`, `Cookie`, and `CF-*` headers on ALL upstream `location` blocks before reaching `apps/api`. Access logs MUST be disabled (`access_log off;`) on session-join routes and restricted to path-only (`$request_method $status $uri` — NEVER `$request_uri` or query strings) everywhere else.
- **Zero Third-Party Sub-Processors:** Never load external fonts (e.g., Google Fonts), CDNs, analytics (GA/Meta), crash trackers, or cookies. CSP must enforce `default-src 'self'` in both `vite.config.ts` (`server.headers` AND `preview.headers`) and `infra/nginx/nginx.conf`.

## 2. Trauma-Informed & Pedagogical UX Rules
- **Safety Chrome Everywhere:** The persistent **„Помощ сега“** button (`<= 1 tap` to open helpline modal with keyboard focus trap + `Escape` close) and **„Стоп / Пропусни сцена“** escape hatch (leading to `calm_pause` with resume + exit-to-debrief actions) must remain reachable across all active scenario states.
- **Content Warnings:** Never expose a scene's `body` or `media` while `state === "content_warning"` on a `scene` node; only `kind === "content_warning"` intro nodes display their instructional `body` alongside the warning banner.
- **5-R & Anti-Forwarding Law:** Every `fiveRTag: "record"` choice MUST set `legalNoForwardWarning: true` and visibly display `<LegalCallout />` warning students NEVER to forward/share intimate or abusive material before advancing. Passive "do nothing" choices MUST use `fiveRTag: "non_intervention"` (never conflate inaction with active 5-R tags).
- **Zero Gamification:** Never add points, timers, countdowns, stars, streaks, leaderboards, or punitive "wrong answer" framing.
- **Bulgarian Copy Quality:** All `.bg.json`, `.bg.vtt`, and Bulgarian UI strings must use natural, grammatically accurate Bulgarian in pure Cyrillic — inspect every string for accidental Latin lookalike characters (e.g., `telefонна`, `grupовия`) before committing.

## 3. Technical & CI Rules (No Silent Test Masking!)
- **Static Assets in Vite:** Place runtime-fetched JSON/WebVTT/media files under `public/` (referenced via `/scenarios/...`, `/subtitles/...`) and include extensions in Workbox `globPatterns`. NEVER `fetch("/src/...")`.
- **Nginx <-> Hono Route Parity:** Verify `proxy_pass` trailing-slash semantics match `apps/api` routes (`/api/...`) end-to-end.
- **No Fake or Swallowed Tests:** NEVER mask failing commands in CI or scripts with `|| true`, `|| echo`, or empty `touch` log fixtures. Every Playwright selector must match exact rendered text, and `forensic-scan.sh` must fail non-zero on missing log files or any IP/session-code/cookie match.
- **Pre-PR Verification Checklist (Run in order):**
  1. `pnpm typecheck`
  2. `pnpm test`
  3. `pnpm exec tsx scripts/generate-data-dictionary.ts && git diff --exit-code docs/compliance/dpia-data-dictionary.md`
  4. `pnpm --filter @kbnp/student-pwa exec vite build && pnpm --filter @kbnp/student-pwa exec playwright test`
- **PR Sizing:** Keep PRs scoped to 1–2 sub-issues at a time so diffs stay small and auditable.
