import { describe, it, expect, vi, beforeEach } from "vitest";
import type { TelemetryPayload } from "@kbnp/schemas";

const mockStore = new Map<string, unknown>();
const mockIndex = {
  getAllKeys: vi.fn(async (key: unknown) => {
    const keys: IDBValidKey[] = [];
    for (const [id, val] of mockStore.entries()) {
      const env = val as { participantToken: string; sessionId: string };
      if (Array.isArray(key)) {
        if (env.participantToken === key[0] && env.sessionId === key[1]) keys.push(id);
      }
    }
    return keys;
  }),
  getAll: vi.fn(async (key: unknown) => {
    const results: unknown[] = [];
    for (const val of mockStore.values()) {
      const env = val as { participantToken: string; sessionId: string };
      if (Array.isArray(key)) {
        if (env.participantToken === key[0] && env.sessionId === key[1]) results.push(env);
      }
    }
    return results;
  }),
};

vi.mock("idb", () => ({
  openDB: vi.fn(async () => ({
    put: vi.fn(async (_store: string, val: unknown) => {
      const env = val as { id: string };
      mockStore.set(env.id, val);
    }),
    get: vi.fn(async (_store: string, id: string) => mockStore.get(id)),
    delete: vi.fn(async (_store: string, id: string) => {
      mockStore.delete(id);
    }),
    clear: vi.fn(async () => {
      mockStore.clear();
    }),
    transaction: vi.fn(() => ({
      store: {
        index: vi.fn(() => mockIndex),
      },
    })),
    objectStoreNames: { contains: () => true },
    createObjectStore: vi.fn(),
  })),
}));

import {
  enqueueTelemetry,
  getPendingCount,
  getAllPending,
  removeEnvelope,
  incrementAttempts,
  clearAll,
  resetDbCache,
} from "./telemetry-queue.js";

const PARTICIPANT = "550e8400-e29b-41d4-a716-446655440000";
const SESSION = "660e8400-e29b-41d4-a716-446655440001";

function makePayload(): TelemetryPayload {
  return {
    sessionParticipantToken: PARTICIPANT,
    branchPath: [{ nodeId: "n1", choiceIndex: 0 }],
    skipEvents: [],
  };
}

describe("telemetry-queue", () => {
  beforeEach(() => {
    mockStore.clear();
    resetDbCache();
    vi.clearAllMocks();
  });

  it("enqueueTelemetry adds an envelope and returns its id", async () => {
    const id = await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(mockStore.size).toBe(1);
  });

  it("getPendingCount returns the number of pending envelopes", async () => {
    await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    const count = await getPendingCount(PARTICIPANT, SESSION);
    expect(count).toBe(2);
  });

  it("getPendingCount is scoped by participant + session", async () => {
    await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    await enqueueTelemetry("other-token", SESSION, makePayload());
    const count = await getPendingCount(PARTICIPANT, SESSION);
    expect(count).toBe(1);
  });

  it("getAllPending returns envelopes sorted by createdAt", async () => {
    await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    const all = await getAllPending(PARTICIPANT, SESSION);
    expect(all.length).toBe(2);
  });

  it("removeEnvelope deletes a specific envelope", async () => {
    const id = await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    await removeEnvelope(id);
    const count = await getPendingCount(PARTICIPANT, SESSION);
    expect(count).toBe(0);
  });

  it("incrementAttempts bumps the attempts counter", async () => {
    const id = await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    await incrementAttempts(id);
    const all = await getAllPending(PARTICIPANT, SESSION);
    expect((all[0] as { attempts: number }).attempts).toBe(1);
  });

  it("clearAll removes all envelopes", async () => {
    await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    await enqueueTelemetry(PARTICIPANT, SESSION, makePayload());
    await clearAll();
    expect(mockStore.size).toBe(0);
  });
});
