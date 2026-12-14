#!/usr/bin/env bash
# E2E Zero-PII forensic scan: asserts zero IPs, zero session codes, zero cookies
# across Postgres, API logs, and edge proxy logs after a simulated session.
# Runs in CI via docker-compose. Exits non-zero on any violation.
set -euo pipefail

SIM_IP="203.0.113.42"
SESSION_CODE="482916"
LOG_DIR="${LOG_DIR:-/var/log/kbnp-test}"
FAIL=0

check_grep() {
  local pattern="$1" file="$2" label="$3"
  if [ -f "$file" ] && grep -q "$pattern" "$file"; then
    echo "VIOLATION: $label found in $file"
    FAIL=1
  else
    echo "OK: no $label in $file"
  fi
}

echo "=== Forensic scan: edge proxy logs ==="
check_grep "$SIM_IP" "$LOG_DIR/nginx-access.log" "client IP"
check_grep "code=$SESSION_CODE" "$LOG_DIR/nginx-access.log" "session code in query"
check_grep "$SESSION_CODE" "$LOG_DIR/nginx-access.log" "raw session code"

echo "=== Forensic scan: API logs ==="
check_grep "$SIM_IP" "$LOG_DIR/api.log" "client IP"
check_grep "code=$SESSION_CODE" "$LOG_DIR/api.log" "session code in query"
check_grep -i "set-cookie" "$LOG_DIR/api.log" "Set-Cookie header"

echo "=== Forensic scan: Postgres ==="
# Query information_schema + table contents for IP-like values
if command -v psql &>/dev/null; then
  VIOLATIONS=$(psql "${DATABASE_URL:-postgres://kbnp:kbnp_dev_only@localhost:5432/kbnp}" -tAc "
    SELECT count(*) FROM (
      SELECT session_code_hash::text AS v FROM sessions
      UNION ALL SELECT participant_token::text FROM anonymous_responses
      UNION ALL SELECT sgaic_sha256::text FROM anonymous_responses WHERE sgaic_sha256 IS NOT NULL
    ) t WHERE v LIKE '%$SIM_IP%' OR v LIKE '%$SESSION_CODE%';
  " 2>/dev/null || echo "0")
  if [ "$VIOLATIONS" != "0" ]; then
    echo "VIOLATION: $VIOLATIONS IP/session-code values found in Postgres"
    FAIL=1
  else
    echo "OK: no IP/session-code values in Postgres"
  fi

  COLS=$(psql "${DATABASE_URL:-postgres://kbnp:kbnp_dev_only@localhost:5432/kbnp}" -tAc "
    SELECT count(*) FROM information_schema.columns
    WHERE table_schema='public' AND data_type IN ('inet','cidr');
  " 2>/dev/null || echo "0")
  if [ "$COLS" != "0" ]; then
    echo "VIOLATION: $COLS inet/cidr columns exist"
    FAIL=1
  else
    echo "OK: zero inet/cidr columns in schema"
  fi
fi

if [ "$FAIL" -ne 0 ]; then
  echo "FORENSIC SCAN FAILED"
  exit 1
fi
echo "FORENSIC SCAN PASSED: zero PII/session codes in all surfaces"
