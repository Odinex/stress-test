import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Context, Next } from "hono";
import { InMemorySessionStore, type SessionStore } from "./session-store.js";
import { InMemoryTelemetryStore, type TelemetryStore } from "./telemetry-store.js";
import { createSessionsRouter } from "./sessions.js";
import { createTelemetryRouter } from "./telemetry.js";

const MAX_BODY_BYTES = 32 * 1024;
const BLOCKED_HEADERS = [
  "x-forwarded-for",
  "x-real-ip",
  "forwarded",
  "via",
  "cookie",
  "cf-connecting-ip",
  "cf-ray",
];

export function createApp(store?: SessionStore, telemetryStore?: TelemetryStore) {
  const app = new Hono();

  app.use("*", bodyLimit({ maxSize: MAX_BODY_BYTES }));

  app.use("*", async (c: Context, next: Next) => {
    const contentType = c.req.header("content-type") ?? "";
    if (!contentType.includes("application/json") && c.req.method !== "GET" && c.req.method !== "HEAD") {
      return c.json({ error: "unsupported_media_type" }, 415);
    }
    await next();
  });

  app.use("*", async (c: Context, next: Next) => {
    for (const h of BLOCKED_HEADERS) {
      if (c.req.header(h) !== undefined) {
        return c.json({ error: "forbidden_header" }, 400);
      }
    }
    await next();
  });

  app.get("/health", (c) => c.json({ status: "ok" }));
  app.get("/api/health", (c) => c.json({ status: "ok" }));

  const sessionStore = store ?? new InMemorySessionStore();
  const tStore = telemetryStore ?? new InMemoryTelemetryStore();

  app.route("/", createSessionsRouter(sessionStore));
  app.route("/", createTelemetryRouter(sessionStore, tStore));

  return app;
}
