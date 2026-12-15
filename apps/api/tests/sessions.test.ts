import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  InMemorySessionStore,
  MAX_FAILED_ATTEMPTS,
  FREE_ATTEMPTS,
  backoffDelayMs,
} from "../src/session-store.js";
import { createSessionsRouter } from "../src/sessions.js";

function makeApp() {
  const app = new Hono();
  app.use("*", bodyLimit({ maxSize: 32 * 1024 }));
  const store = new InMemorySessionStore();
  app.route("/", createSessionsRouter(store));
  return { app, store };
}

async function createSession(app: Hono, gradeTag = "grade-9", durationMinutes = 120) {
  const res = await app.request("/api/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ gradeTag, durationMinutes }),
  });
  expect(res.status).toBe(201);
  return res.json() as Promise<{ sessionId: string; code: string; joinUrl: string; expiresAt: string }>;
}

describe("POST /api/sessions", () => {
  it("creates a session and returns 6-digit code, sessionId, joinUrl, expiresAt", async () => {
    const { app } = makeApp();
    const result = await createSession(app);
    expect(result.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(result.code).toMatch(/^\d{6}$/);
    expect(result.joinUrl).toContain(`code=${result.code}`);
    expect(result.joinUrl).toContain(`session=${result.sessionId}`);
    expect(new Date(result.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("rejects invalid grade tag", async () => {
    const { app } = makeApp();
    const res = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gradeTag: "grade-99", durationMinutes: 60 }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects duration out of range", async () => {
    const { app } = makeApp();
    const res = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gradeTag: "grade-9", durationMinutes: 10 }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects unknown fields (strict schema)", async () => {
    const { app } = makeApp();
    const res = await app.request("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gradeTag: "grade-9", durationMinutes: 60, studentName: "Ivan" }),
    });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/sessions/join", () => {
  it("returns sessionId and sessionParticipantToken on valid join", async () => {
    const { app } = makeApp();
    const session = await createSession(app);
    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionCode: session.code, sessionId: session.sessionId }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.sessionId).toBe(session.sessionId);
    expect(body.sessionParticipantToken).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.expiresAt).toBeDefined();
  });

  it("returns sessionId on valid join without sessionId in request (hash lookup)", async () => {
    const { app } = makeApp();
    const session = await createSession(app);
    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionCode: session.code }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.sessionId).toBe(session.sessionId);
    expect(body.sessionParticipantToken).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("rejects invalid 6-digit format", async () => {
    const { app } = makeApp();
    for (const bad of ["12345", "1234567", "abcdef", ""]) {
      const res = await app.request("/api/sessions/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionCode: bad }),
      });
      expect(res.status).toBe(400);
    }
  });

  it("rejects wrong code with 401 invalid_code (free attempts, no lock)", async () => {
    const { app } = makeApp();
    const session = await createSession(app);
    const wrongCode = session.code === "000000" ? "000001" : "000000";
    for (let i = 0; i < FREE_ATTEMPTS; i++) {
      const res = await app.request("/api/sessions/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionCode: wrongCode, sessionId: session.sessionId }),
      });
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("invalid_code");
    }
  });

  it("enforces server-side lock from attempt 3 (exponential backoff)", async () => {
    const { app } = makeApp();
    const session = await createSession(app);
    const wrongCode = session.code === "000000" ? "000001" : "000000";

    for (let i = 0; i < FREE_ATTEMPTS; i++) {
      await app.request("/api/sessions/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionCode: wrongCode, sessionId: session.sessionId }),
      });
    }

    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionCode: wrongCode, sessionId: session.sessionId }),
    });
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe("locked");
    expect(body.retryAfterMs).toBeGreaterThan(0);
    expect(body.retryAfterMs).toBeLessThanOrEqual(backoffDelayMs(FREE_ATTEMPTS + 1));
  });

  it("hard locks at MAX_FAILED_ATTEMPTS and rejects even valid code", async () => {
    const { app } = makeApp();
    const session = await createSession(app);
    const wrongCode = session.code === "000000" ? "000001" : "000000";

    let lastRes;
    for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
      lastRes = await app.request("/api/sessions/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionCode: wrongCode, sessionId: session.sessionId }),
      });
    }
    expect(lastRes!.status).toBe(429);

    const validRes = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionCode: session.code, sessionId: session.sessionId }),
    });
    expect(validRes.status).toBe(429);
  });

  it("rejects unknown session code with 401", async () => {
    const { app } = makeApp();
    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionCode: "123456" }),
    });
    expect(res.status).toBe(401);
  });

  it("rejects expired session with 410", async () => {
    const { app, store } = makeApp();
    const session = await createSession(app, "grade-9", 30);
    const record = await store.findById(session.sessionId);
    expect(record).not.toBeNull();
    record!.expiresAt = new Date(Date.now() - 1000);
    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionCode: session.code, sessionId: session.sessionId }),
    });
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.error).toBe("expired");
  });

  it("expired session code does not match active lookup (collision guard)", async () => {
    const { app, store } = makeApp();
    const session = await createSession(app, "grade-9", 30);
    const record = await store.findById(session.sessionId);
    expect(record).not.toBeNull();
    record!.expiresAt = new Date(Date.now() - 1000);
    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionCode: session.code }),
    });
    expect(res.status).toBe(401);
  });

  it("does not set cookies on any response", async () => {
    const { app } = makeApp();
    const session = await createSession(app);
    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionCode: session.code, sessionId: session.sessionId }),
    });
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});
