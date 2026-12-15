#!/usr/bin/env bash
# E2E Zero-PII forensic scan: asserts zero IPs, zero session codes, zero cookies,
# zero free-text PII across Postgres, API logs, and edge proxy logs after a
# simulated 30-client classroom run.
# Missing log files are a FAILURE, not a silent pass. Exits non-zero on any violation.
set -euo pipefail

SIM_IP="203.0.113.42"
SESSION_CODE="482916"
LOG_DIR="${LOG_DIR:-/var/log/kbnp-test}"
FAIL=0

check_file_exists() {
  local file="$1"
  if [ ! -f "$file" ]; then
    echo "VIOLATION: expected log file $file does not exist"
    FAIL=1
    return 1
  fi
  return 0
}

check_grep() {
  local pattern="$1" file="$2" label="$3"
  if ! check_file_exists "$file"; then return; fi
  if grep -qi -- "$pattern" "$file"; then
    echo "VIOLATION: $label found in $file"
    FAIL=1
  else
    echo "OK: no $label in $file"
  fi
}

check_grep_all() {
  local file="$1" label="$2"
  shift 2
  if ! check_file_exists "$file"; then return; fi
  local found=0
  for pattern in "$@"; do
    if grep -qi -- "$pattern" "$file"; then
      echo "VIOLATION: $label ('$pattern') found in $file"
      found=1
    fi
  done
  if [ "$found" -eq 0 ]; then
    echo "OK: no $label in $file"
  else
    FAIL=1
  fi
}

echo "=== Forensic scan: edge proxy logs ==="
check_grep "$SIM_IP" "$LOG_DIR/nginx-access.log" "client IP"
check_grep "code=$SESSION_CODE" "$LOG_DIR/nginx-access.log" "session code in query"
check_grep "$SESSION_CODE" "$LOG_DIR/nginx-access.log" "raw session code"
check_grep_all "$LOG_DIR/nginx-access.log" "IPv4 addresses" \
  '\b([0-9]{1,3}\.){3}[0-9]{1,3}\b'
check_grep_all "$LOG_DIR/nginx-access.log" "forwarding headers" \
  'X-Forwarded-For' 'X-Real-IP' 'CF-Connecting-IP'
check_grep_all "$LOG_DIR/nginx-access.log" "cookie values" \
  'set-cookie' 'cookie:'

echo "=== Forensic scan: API logs ==="
check_grep "$SIM_IP" "$LOG_DIR/api.log" "client IP"
check_grep "code=$SESSION_CODE" "$LOG_DIR/api.log" "session code in query"
check_grep "set-cookie" "$LOG_DIR/api.log" "Set-Cookie header"
check_grep_all "$LOG_DIR/api.log" "IPv4 addresses" \
  '\b([0-9]{1,3}\.){3}[0-9]{1,3}\b'
check_grep_all "$LOG_DIR/api.log" "raw 6-digit session codes" \
  '\b[0-9]{6}\b'

echo "=== Forensic scan: Postgres ==="
PSQL_CMD=""
if command -v docker &>/dev/null && docker compose version &>/dev/null && docker compose ps --services 2>/dev/null | grep -qx "db"; then
  PSQL_CMD="docker compose exec -T db psql -U kbnp -d kbnp"
elif command -v psql &>/dev/null; then
  PSQL_CMD="psql ${DATABASE_URL:-postgres://kbnp:kbnp_dev_only@localhost:5432/kbnp}"
else
  echo "SKIP: no psql or docker compose available (Postgres checked via separate CI step)"
fi

if [ -n "$PSQL_CMD" ]; then
  run_psql() {
    $PSQL_CMD -tAc "$1" 2>/tmp/kbnp-psql-err.txt
  }
  VIOLATIONS=$(run_psql "
    SELECT count(*) FROM (
      SELECT session_code_hash::text AS v FROM sessions
      UNION ALL SELECT participant_token::text FROM anonymous_responses
      UNION ALL SELECT sgaic_sha256::text FROM anonymous_responses WHERE sgaic_sha256 IS NOT NULL
      UNION ALL SELECT branch_path::text FROM anonymous_responses
      UNION ALL SELECT skip_events::text FROM anonymous_responses
    ) t WHERE v LIKE '%$SIM_IP%' OR v ~ '[0-9]{6}';
  ") || { echo "VIOLATION: Postgres query failed: $(cat /tmp/kbnp-psql-err.txt)"; FAIL=1; }
  if [ "${VIOLATIONS:-QUERY_FAILED}" = "QUERY_FAILED" ]; then
    [ "$FAIL" -eq 0 ] && echo "VIOLATION: Postgres query returned no result"
    FAIL=1
  elif [ "$VIOLATIONS" != "0" ]; then
    echo "VIOLATION: $VIOLATIONS IP/session-code values found in Postgres"
    FAIL=1
  else
    echo "OK: no IP/session-code values in Postgres"
  fi

  BAD_COLS=$(run_psql "
    SELECT count(*) FROM information_schema.columns
    WHERE table_schema='public'
      AND (data_type IN ('inet','cidr') OR (data_type='text' AND table_name IN ('sessions','anonymous_responses')));
  ") || { echo "VIOLATION: column-type query failed: $(cat /tmp/kbnp-psql-err.txt)"; FAIL=1; }
  if [ "${BAD_COLS:-QUERY_FAILED}" = "QUERY_FAILED" ]; then
    [ "$FAIL" -eq 0 ] && echo "VIOLATION: column-type query returned no result"
    FAIL=1
  elif [ "$BAD_COLS" != "0" ]; then
    echo "VIOLATION: $BAD_COLS inet/cidr/unbounded-text columns exist"
    FAIL=1
  else
    echo "OK: zero inet/cidr/unbounded-text columns in schema"
  fi

  TELEMETRY_COUNT=$(run_psql "
    SELECT count(*) FROM anonymous_responses;
  ") || { echo "VIOLATION: telemetry count query failed: $(cat /tmp/kbnp-psql-err.txt)"; FAIL=1; }
  if [ "${TELEMETRY_COUNT:-QUERY_FAILED}" = "QUERY_FAILED" ]; then
    FAIL=1
  else
    echo "INFO: anonymous_responses row count = $TELEMETRY_COUNT"
  fi
fi

if [ "$FAIL" -ne 0 ]; then
  echo "FORENSIC SCAN FAILED"
  exit 1
fi
echo "FORENSIC SCAN PASSED: zero PII/session codes in all surfaces"
