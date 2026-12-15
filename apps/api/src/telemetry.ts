import { Hono } from "hono";
import { TelemetryRequestSchema } from "@kbnp/schemas";
import type { SessionStore } from "./session-store.js";
import type { TelemetryStore } from "./telemetry-store.js";

export function createTelemetryRouter(
  sessionStore: SessionStore,
  telemetryStore: TelemetryStore,
): Hono {
  const app = new Hono();

  app.post("/api/telemetry", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = TelemetryRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "invalid_payload" }, 400);
    }

    const { sessionId, payload } = parsed.data;
    const session = await sessionStore.findById(sessionId);
    if (!session) {
      return c.json({ error: "session_not_found" }, 404);
    }

    if (session.expiresAt <= new Date()) {
      return c.json({ error: "expired" }, 410);
    }

    const record = await telemetryStore.insertTelemetry(sessionId, payload);
    return c.json(
      {
        id: record.id,
        expiresAt: record.expiresAt.toISOString(),
      },
      201,
    );
  });

  return app;
}
