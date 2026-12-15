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

function resolveCodeHashSecret(): string {
  const secret = process.env.SESSION_CODE_HASH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_CODE_HASH_SECRET is required in production");
  }
  return secret ?? "dev-only-secret-change-me";
}

const CODE_HASH_SECRET = resolveCodeHashSecret();

export function createSessionsRouter(store: SessionStore): Hono {
  const app = new Hono();

  app.post("/api/sessions", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = SessionCreateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "invalid_request" }, 400);
    }

    const expiresAt = new Date(Date.now() + parsed.data.durationMinutes * 60 * 1000);

    let code: string;
    let codeHash: string;
    for (let attempt = 0; attempt < 5; attempt++) {
      code = generateSessionCode();
      codeHash = hashSessionCode(code, CODE_HASH_SECRET);
      const existing = await store.findActiveByCodeHash(codeHash);
      if (!existing) break;
    }

    const session = await store.createSession(
      { gradeTag: parsed.data.gradeTag, durationMinutes: parsed.data.durationMinutes },
      codeHash!,
      expiresAt,
    );

    return c.json(
      {
        sessionId: session.id,
        code: code!,
        joinUrl: `/join?session=${session.id}&code=${code!}`,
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
      session = await store.findActiveByCodeHash(submittedHash);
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
      if (result.lockedUntil && result.lockedUntil > now) {
        const retryAfterMs = result.lockedUntil.getTime() - now.getTime();
        return c.json({ error: "locked", retryAfterMs }, 429);
      }
      const delay = backoffDelayMs(result.failedAttempts);
      return c.json({ error: "invalid_code", retryAfterMs: delay }, 401);
    }

    await store.resetFailedAttempts(session.id);
    return c.json(
      {
        sessionId: session.id,
        sessionParticipantToken: randomUUID(),
        expiresAt: session.expiresAt.toISOString(),
      },
      200,
    );
  });

  return app;
}
