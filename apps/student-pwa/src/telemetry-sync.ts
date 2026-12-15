import type { TelemetryPayload } from "@kbnp/schemas";
import {
  enqueueTelemetry,
  getAllPending,
  getPendingCount,
  incrementAttempts,
  removeEnvelope,
  type OutboxEnvelope,
} from "./telemetry-queue.js";

export interface SyncResult {
  sent: number;
  failed: number;
  pending: number;
}

export type SyncCallback = (result: SyncResult) => void;

export interface TelemetrySyncService {
  queue(payload: TelemetryPayload): Promise<string>;
  flush(): Promise<SyncResult>;
  start(): void;
  stop(): void;
  getPending(): Promise<number>;
  onSync(callback: SyncCallback): void;
}

export function createTelemetrySyncService(
  participantToken: string,
  sessionId: string,
): TelemetrySyncService {
  let callbacks: SyncCallback[] = [];
  let started = false;
  let flushing = false;

  async function flush(): Promise<SyncResult> {
    if (flushing) {
      const pending = await getPendingCount(participantToken, sessionId);
      return { sent: 0, failed: 0, pending };
    }
    flushing = true;
    try {
      const pending = await getAllPending(participantToken, sessionId);
      let sent = 0;
      let failed = 0;
      for (const envelope of pending) {
        try {
          const res = await sendEnvelope(envelope);
          if (res.ok) {
            await removeEnvelope(envelope.id);
            sent += 1;
          } else {
            await incrementAttempts(envelope.id);
            failed += 1;
          }
        } catch {
          await incrementAttempts(envelope.id);
          failed += 1;
        }
      }
      const remaining = await getPendingCount(participantToken, sessionId);
      const result: SyncResult = { sent, failed, pending: remaining };
      for (const cb of callbacks) cb(result);
      return result;
    } finally {
      flushing = false;
    }
  }

  async function sendEnvelope(envelope: OutboxEnvelope): Promise<Response> {
    return fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: envelope.sessionId, payload: envelope.payload }),
    });
  }

  function handleOnline(): void {
    void flush();
  }

  function handleVisibilityChange(): void {
    if (document.visibilityState === "visible") {
      void flush();
    }
  }

  return {
    async queue(payload: TelemetryPayload): Promise<string> {
      const id = await enqueueTelemetry(participantToken, sessionId, payload);
      return id;
    },
    flush,
    start(): void {
      if (started) return;
      started = true;
      window.addEventListener("online", handleOnline);
      document.addEventListener("visibilitychange", handleVisibilityChange);
      void flush();
    },
    stop(): void {
      if (!started) return;
      started = false;
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    },
    async getPending(): Promise<number> {
      return getPendingCount(participantToken, sessionId);
    },
    onSync(callback: SyncCallback): void {
      callbacks.push(callback);
    },
  };
}
