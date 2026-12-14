import { describe, it, expect } from "vitest";
import { createApp } from "../src/middleware.js";

describe("API guardrails", () => {
  const app = createApp();

  it("rejects multipart/form-data with 415", async () => {
    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=---" },
      body: "------",
    });
    expect(res.status).toBe(415);
  });

  it("rejects oversized payloads with 413", async () => {
    const bigBody = JSON.stringify({ data: "x".repeat(33 * 1024) });
    const res = await app.request("/api/sessions/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: bigBody,
    });
    expect(res.status).toBe(413);
  });

  it("rejects requests carrying X-Forwarded-For with 400", async () => {
    const res = await app.request("/health", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });
    expect(res.status).toBe(400);
  });

  it("rejects requests carrying Cookie header with 400", async () => {
    const res = await app.request("/health", {
      headers: { cookie: "session=abc" },
    });
    expect(res.status).toBe(400);
  });

  it("accepts clean GET /health", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});
