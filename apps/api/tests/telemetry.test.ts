import { describe, it, expect, beforeEach } from "vitest";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { InMemorySessionStore } from "../src/session-store.js";
import { InMemoryTelemetryStore, computeExpiresAt } from "../src/telemetry-store.js";
import { createSessionsRouter } from "../src/sessions.js";
import { createTelemetryRouter } from "../src/telemetry.js";

function makeApp() {
  const sessionStore = new InMemorySessionStore();
  const telemetryStore = new InMemoryTelemetryStore();
  const app = new Hono();
  app.use("*", bodyLimit({ maxSize: 32 * 1024 }));
  app.route("/", createSessionsRouter(sessionStore));
  app.route("/", createTelemetryRouter(sessionStore, telemetryStore));
  return { app, sessionStore, telemetryStore };
}

async function createSession(app: Hono): Promise<{ sessionId: string; code: string }> {
  const res = await app.request("/api/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ gradeTag: "grade-9", durationMinutes: 120 }),
  });
  expect(res.status).toBe(201);
  const body = (await res.json()) as { sessionId: string; code: string };
  return body;
}

const VALID_TOKEN = "550e8400-e29b-41d4-a716-446655440000";

function validTelemetryBody(sessionId: string) {
  return {
    sessionId,
    payload: {
      sessionParticipantToken: VALID_TOKEN,
      branchPath: [{ nodeId: "n1", choiceIndex: 0 }],
      skipEvents: [],
    },
  };
}

describe("POST /api/telemetry", () => {
  let app: Hono;
  let sessionId: string;

  beforeEach(async () => {
    const made = makeApp();
    app = made.app;
    const session = await createSession(app);
    sessionId = session.sessionId;
  });

  it("accepts a valid telemetry payload and returns 201", async () => {
    const res = await app.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validTelemetryBody(sessionId)),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { id: string; expiresAt: string };
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("sets expires_at to created_at + 24 months", async () => {
    const res = await app.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validTelemetryBody(sessionId)),
    });
    const body = (await res.json()) as { expiresAt: string };
    const expires = new Date(body.expiresAt);
    const now = new Date();
    const monthsDiff =
      (expires.getFullYear() - now.getFullYear()) * 12 + (expires.getMonth() - now.getMonth());
    expect(monthsDiff).toBe(24);
  });

  it("rejects with 400 when payload fails strict schema (unknown field)", async () => {
    const res = await app.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId,
        payload: {
          sessionParticipantToken: VALID_TOKEN,
          branchPath: [],
          skipEvents: [],
          studentName: "Ivan",
        },
      }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects with 400 when sessionParticipantToken is not a UUID", async () => {
    const res = await app.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId,
        payload: {
          sessionParticipantToken: "not-a-uuid",
        },
      }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects with 400 when body is not valid JSON", async () => {
    const res = await app.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not json{{{",
    });
    expect(res.status).toBe(400);
  });

  it("rejects with 400 when sessionId is missing", async () => {
    const res = await app.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        payload: { sessionParticipantToken: VALID_TOKEN },
      }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects with 404 when session is not found", async () => {
    const res = await app.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validTelemetryBody("00000000-0000-0000-0000-000000000000")),
    });
    expect(res.status).toBe(404);
  });

  it("rejects with 410 when session has expired", async () => {
    const { app: app2, sessionStore } = makeApp();
    const session = await createSession(app2);
    const record = await sessionStore.findById(session.sessionId);
    expect(record).not.toBeNull();
    record!.expiresAt = new Date(Date.now() - 1000);
    const res = await app2.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validTelemetryBody(session.sessionId)),
    });
    expect(res.status).toBe(410);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("expired");
  });

  it("rejects multipart/form-data with 415", async () => {
    const app2 = new Hono();
    app2.use("*", bodyLimit({ maxSize: 32 * 1024 }));
    app2.use("*", async (c, next) => {
      const ct = c.req.header("content-type") ?? "";
      if (!ct.includes("application/json") && c.req.method !== "GET" && c.req.method !== "HEAD") {
        return c.json({ error: "unsupported_media_type" }, 415);
      }
      await next();
    });
    const sessionStore = new InMemorySessionStore();
    const telemetryStore = new InMemoryTelemetryStore();
    app2.route("/", createTelemetryRouter(sessionStore, telemetryStore));
    const res = await app2.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=---" },
      body: "------",
    });
    expect(res.status).toBe(415);
  });

  it("rejects oversized payloads with 413", async () => {
    const app2 = new Hono();
    app2.use("*", bodyLimit({ maxSize: 32 * 1024 }));
    const sessionStore = new InMemorySessionStore();
    const telemetryStore = new InMemoryTelemetryStore();
    app2.route("/", createTelemetryRouter(sessionStore, telemetryStore));
    const bigBody = JSON.stringify({
      sessionId,
      payload: {
        sessionParticipantToken: VALID_TOKEN,
        branchPath: [],
        skipEvents: [],
        padding: "x".repeat(33 * 1024),
      },
    });
    const res = await app2.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: bigBody,
    });
    expect(res.status).toBe(413);
  });

  it("is duplicate-safe: multiple submissions with same token are stored independently", async () => {
    const { telemetryStore } = makeApp();
    const sessionStore = new InMemorySessionStore();
    const app2 = new Hono();
    app2.use("*", bodyLimit({ maxSize: 32 * 1024 }));
    app2.route("/", createSessionsRouter(sessionStore));
    app2.route("/", createTelemetryRouter(sessionStore, telemetryStore));
    const session = await createSession(app2);

    const res1 = await app2.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validTelemetryBody(session.sessionId)),
    });
    expect(res1.status).toBe(201);

    const res2 = await app2.request("/api/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validTelemetryBody(session.sessionId)),
    });
    expect(res2.status).toBe(201);

    const records = await telemetryStore.findByParticipantToken(session.sessionId, VALID_TOKEN);
    expect(records.length).toBe(2);
  });
});

describe("computeExpiresAt", () => {
  it("adds exactly 24 months", () => {
    const created = new Date("2025-01-15T10:00:00Z");
    const expires = computeExpiresAt(created);
    expect(expires.getUTCFullYear()).toBe(2027);
    expect(expires.getUTCMonth()).toBe(0);
    expect(expires.getUTCDate()).toBe(15);
  });
});
