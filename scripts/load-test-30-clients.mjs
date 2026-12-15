#!/usr/bin/env node
/**
 * Load test: 30 concurrent clients sharing one NAT IPv4 join a session
 * and sync telemetry payloads. Simulates degraded classroom Wi-Fi
 * (3 Mbps, 20% packet loss) via optional `tc netem` on the host.
 *
 * Usage:
 *   node scripts/load-test-30-clients.mjs [--base-url http://localhost] [--clients 30] [--session-code CODE]
 *
 * Prerequisites:
 *   - Full stack running: docker compose up -d
 *   - A session created: curl -X POST http://localhost/api/sessions -H 'content-type: application/json' -d '{"gradeTag":"grade-9","durationMinutes":120}'
 *
 * Exit codes: 0 = all clients joined <15s and 100% telemetry delivered, 1 = failure.
 */

const BASE_URL = parseArg("--base-url") ?? "http://localhost";
const CLIENT_COUNT = Number(parseArg("--clients") ?? "30");
const SESSION_CODE_OVERRIDE = parseArg("--session-code");
const JOIN_DEADLINE_MS = 15_000;

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

async function createSession() {
  const res = await fetch(`${BASE_URL}/api/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ gradeTag: "grade-9", durationMinutes: 120 }),
  });
  if (!res.ok) throw new Error(`createSession failed: ${res.status}`);
  return res.json();
}

async function joinClient(sessionId, code, clientIndex) {
  const start = Date.now();
  const maxRetries = 5;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const res = await fetch(`${BASE_URL}/api/sessions/join`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionCode: code, sessionId }),
      });
      if (res.ok) {
        const body = await res.json();
        const elapsed = Date.now() - start;
        return { ok: true, elapsed, participantToken: body.sessionParticipantToken };
      }
      if (res.status === 429 || res.status === 401) {
        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
        continue;
      }
      return { ok: false, status: res.status, elapsed: Date.now() - start };
    } catch {
      await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
    }
  }
  return { ok: false, elapsed: Date.now() - start, error: "max retries exceeded" };
}

async function sendTelemetry(sessionId, participantToken, clientIndex) {
  const maxRetries = 5;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const res = await fetch(`${BASE_URL}/api/telemetry`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId,
          payload: {
            sessionParticipantToken: participantToken,
            branchPath: [{ nodeId: `n${clientIndex}`, choiceIndex: clientIndex % 3 }],
            skipEvents: [],
          },
        }),
      });
      if (res.ok || res.status === 400) return { ok: res.ok, status: res.status };
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        continue;
      }
      return { ok: false, status: res.status };
    } catch {
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  return { ok: false, error: "max retries exceeded" };
}

async function main() {
  console.log(`Load test: ${CLIENT_COUNT} clients on one NAT IPv4 -> ${BASE_URL}`);

  const session = await createSession();
  const code = SESSION_CODE_OVERRIDE ?? session.code;
  console.log(`Session created: ${session.sessionId}, code: ${code}`);

  const joinStart = Date.now();
  const joinResults = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, i) => joinClient(session.sessionId, code, i)),
  );
  const joinElapsed = Date.now() - joinStart;

  const joined = joinResults.filter((r) => r.ok);
  const failed = joinResults.filter((r) => !r.ok);
  const maxJoinLatency = Math.max(...joinResults.map((r) => r.elapsed), 0);

  console.log(`\nJoin results: ${joined.length}/${CLIENT_COUNT} succeeded in ${joinElapsed}ms (max latency ${maxJoinLatency}ms)`);
  if (failed.length > 0) {
    console.log(`Failed joins: ${failed.length}`, failed.slice(0, 5));
  }

  const joinUnder15s = maxJoinLatency < JOIN_DEADLINE_MS;
  console.log(`Join < ${JOIN_DEADLINE_MS}ms: ${joinUnder15s ? "PASS" : "FAIL"} (max ${maxJoinLatency}ms)`);

  const telemetryStart = Date.now();
  const telemetryResults = await Promise.all(
    joined.map((j, i) => sendTelemetry(session.sessionId, j.participantToken, i)),
  );
  const telemetryElapsed = Date.now() - telemetryStart;
  const telemetryOk = telemetryResults.filter((r) => r.ok).length;
  const telemetryPct = joined.length > 0 ? (telemetryOk / joined.length) * 100 : 0;
  console.log(`\nTelemetry results: ${telemetryOk}/${joined.length} delivered (${telemetryPct.toFixed(1)}%) in ${telemetryElapsed}ms`);

  const pass = joined.length === CLIENT_COUNT && joinUnder15s && telemetryPct === 100;
  console.log(`\n${pass ? "LOAD TEST PASSED" : "LOAD TEST FAILED"}`);
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.error("Load test error:", err);
  process.exit(1);
});
