import { Hono } from "hono";
import type { Context, Next } from "hono";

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

export function createApp() {
  const app = new Hono();

  app.use("*", async (c: Context, next: Next) => {
    const contentType = c.req.header("content-type") ?? "";
    if (!contentType.includes("application/json") && c.req.method !== "GET" && c.req.method !== "HEAD") {
      return c.json({ error: "unsupported_media_type" }, 415);
    }
    const contentLength = Number(c.req.header("content-length") ?? "0");
    if (contentLength > MAX_BODY_BYTES) {
      return c.json({ error: "payload_too_large" }, 413);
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

  return app;
}
