import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import {
  SessionCreateRequestSchema,
  SessionJoinRequestSchema,
} from "@kbnp/schemas";
import {
  generateSessionCode,
  hashSessionCode,
  backoffDelayMs,
  MAX_FAILED_ATTEMPTS,
  type SessionStore,
} from "./session-store.js";

const CODE_HASH_SECRET = process.env.SESSION_CODE_HASH_SECRET ?? "dev-only-secret-change-me";

export function createSessionsRouter(store: SessionStore): Hono {
  const app = new Hono();

  app.post("/api/sessions", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = SessionCreateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "invalid_request" }, 400);
    }

    const code = generateSessionCode();
    const codeHash = hashSessionCode(code, CODE_HASH_SECRET);
    const expiresAt = new Date(Date.now() + parsed.data.durationMinutes * 60 * 1000);

    const session = await store.createSession(
      { gradeTag: parsed.data.gradeTag, durationMinutes: parsed.data.durationMinutes },
      codeHash,
      expiresAt,
    );

    return c.json(
      {
        sessionId: session.id,
        code,
        joinUrl: `/join?session=${session.id}`,
        expiresAt: session.expiresAt.toISOString(),
      },
      201,
    );
  });

  app.post("/api/sessions/join", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = SessionJoinRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "invalid_request" }, 400);
    }

    const submittedHash = hashSessionCode(parsed.data.sessionCode, CODE_HASH_SECRET);
    const now = new Date();

    let session = null;
    if (parsed.data.sessionId) {
      session = await store.findById(parsed.data.sessionId);
    } else {
      session = await store.findByCodeHash(submittedHash);
    }

    if (!session) {
      return c.json({ error: "invalid_code" }, 401);
    }

    if (session.expiresAt <= now) {
      return c.json({ error: "expired" }, 410);
    }

    if (session.lockedUntil && session.lockedUntil > now) {
      const retryAfterMs = session.lockedUntil.getTime() - now.getTime();
      return c.json({ error: "locked", retryAfterMs }, 429);
    }

    if (session.sessionCodeHash !== submittedHash) {
      const result = await store.recordFailedAttempt(session.id);
      if (result.failedAttempts >= MAX_FAILED_ATTEMPTS && result.lockedUntil) {
        const retryAfterMs = result.lockedUntil.getTime() - now.getTime();
        return c.json({ error: "locked", retryAfterMs }, 429);
      }
      const delay = backoffDelayMs(result.failedAttempts);
      return c.json({ error: "invalid_code", retryAfterMs: delay }, 401);
    }

    await store.resetFailedAttempts(session.id);
    return c.json(
      {
        sessionParticipantToken: randomUUID(),
        expiresAt: session.expiresAt.toISOString(),
      },
      200,
    );
  });

  return app;
}
