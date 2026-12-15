import { describe, it, expect, vi, beforeEach } from "vitest";
import type { TelemetryPayload } from "@kbnp/schemas";

const mockEnvelopes = new Map<string, { id: string; payload: TelemetryPayload; attempts: number }>();

vi.mock("./telemetry-queue.js", () => ({
  enqueueTelemetry: vi.fn(async (_pt: string, _sid: string, payload: TelemetryPayload) => {
    const id = crypto.randomUUID();
    mockEnvelopes.set(id, { id, payload, attempts: 0 });
    return id;
  }),
  getPendingCount: vi.fn(async () => mockEnvelopes.size),
  getAllPending: vi.fn(async () => [...mockEnvelopes.values()]),
  removeEnvelope: vi.fn(async (id: string) => {
    mockEnvelopes.delete(id);
  }),
  incrementAttempts: vi.fn(async (id: string) => {
    const env = mockEnvelopes.get(id);
    if (env) env.attempts += 1;
  }),
}));

import { createTelemetrySyncService } from "./telemetry-sync.js";

const PARTICIPANT = "550e8400-e29b-41d4-a716-446655440000";
const SESSION = "660e8400-e29b-41d4-a716-446655440001";

function makePayload(): TelemetryPayload {
  return {
    sessionParticipantToken: PARTICIPANT,
    branchPath: [{ nodeId: "n1", choiceIndex: 0 }],
    skipEvents: [],
  };
}

describe("telemetry-sync", () => {
  beforeEach(() => {
    mockEnvelopes.clear();
    vi.clearAllMocks();
  });

  it("queue stores payload and returns id", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);
    const id = await svc.queue(makePayload());
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    vi.unstubAllGlobals();
  });

  it("flush sends all pending envelopes and removes them on success", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);
    await svc.queue(makePayload());
    const result = await svc.flush();
    expect(result.sent).toBe(1);
    expect(result.pending).toBe(0);
    vi.unstubAllGlobals();
  });

  it("flush keeps envelopes on failure (retry-safe)", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);
    await svc.queue(makePayload());
    const result = await svc.flush();
    expect(result.sent).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.pending).toBe(1);
    vi.unstubAllGlobals();
  });

  it("flush handles network errors without crashing", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("network down");
    });
    vi.stubGlobal("fetch", fetchMock);
    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);
    await svc.queue(makePayload());
    const result = await svc.flush();
    expect(result.sent).toBe(0);
    expect(result.pending).toBe(1);
    vi.unstubAllGlobals();
  });

  it("onSync callback fires after flush", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);
    const callback = vi.fn();
    svc.onSync(callback);
    await svc.queue(makePayload());
    await svc.flush();
    expect(callback).toHaveBeenCalled();
    const lastCall = callback.mock.calls[callback.mock.calls.length - 1]?.[0];
    expect(lastCall?.sent).toBe(1);
    vi.unstubAllGlobals();
  });

  it("getPending returns current queue size", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);
    await svc.queue(makePayload());
    await svc.flush();
    const pending = await svc.getPending();
    expect(pending).toBe(1);
    vi.unstubAllGlobals();
  });

  it("flush is idempotent when called concurrently", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);
    await svc.queue(makePayload());
    const [r1, r2] = await Promise.all([svc.flush(), svc.flush()]);
    const totalSent = r1.sent + r2.sent;
    expect(totalSent).toBe(1);
    vi.unstubAllGlobals();
  });

  it("offline queue accumulates then flushes 100% when connectivity returns", async () => {
    let online = false;
    const fetchMock = vi.fn(async () => {
      if (!online) throw new Error("offline");
      return new Response("{}", { status: 201 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);

    online = false;
    await svc.queue(makePayload());
    await svc.queue(makePayload());
    await svc.queue(makePayload());
    let result = await svc.flush();
    expect(result.sent).toBe(0);
    expect(result.pending).toBe(3);

    online = true;
    result = await svc.flush();
    expect(result.sent).toBe(3);
    expect(result.failed).toBe(0);
    expect(result.pending).toBe(0);

    const remaining = await svc.getPending();
    expect(remaining).toBe(0);

    vi.unstubAllGlobals();
  });

  it("manual retry after failure delivers all queued envelopes", async () => {
    let callCount = 0;
    const fetchMock = vi.fn(async () => {
      callCount += 1;
      if (callCount <= 2) return new Response("{}", { status: 500 });
      return new Response("{}", { status: 201 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const svc = createTelemetrySyncService(PARTICIPANT, SESSION);
    await svc.queue(makePayload());
    await svc.queue(makePayload());

    const failResult = await svc.flush();
    expect(failResult.sent).toBe(0);
    expect(failResult.failed).toBe(2);
    expect(failResult.pending).toBe(2);

    const retryResult = await svc.flush();
    expect(retryResult.sent).toBe(2);
    expect(retryResult.pending).toBe(0);

    vi.unstubAllGlobals();
  });
});
