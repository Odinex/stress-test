import { openDB, type IDBPDatabase } from "idb";
import type { TelemetryPayload } from "@kbnp/schemas";

const DB_NAME = "kbnp-telemetry-outbox";
const DB_VERSION = 1;
const STORE_NAME = "outbox";

export interface OutboxEnvelope {
  id: string;
  participantToken: string;
  sessionId: string;
  payload: TelemetryPayload;
  createdAt: number;
  attempts: number;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("by_participant_session", ["participantToken", "sessionId"]);
        }
      },
    });
  }
  return dbPromise;
}

export function resetDbCache(): void {
  dbPromise = null;
}

export async function enqueueTelemetry(
  participantToken: string,
  sessionId: string,
  payload: TelemetryPayload,
): Promise<string> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const envelope: OutboxEnvelope = {
    id,
    participantToken,
    sessionId,
    payload,
    createdAt: Date.now(),
    attempts: 0,
  };
  await db.put(STORE_NAME, envelope);
  return id;
}

export async function getPendingCount(
  participantToken: string,
  sessionId: string,
): Promise<number> {
  const db = await getDb();
  const index = db.transaction(STORE_NAME).store.index("by_participant_session");
  const keys = await index.getAllKeys([participantToken, sessionId]);
  return keys.length;
}

export async function getAllPending(
  participantToken: string,
  sessionId: string,
): Promise<OutboxEnvelope[]> {
  const db = await getDb();
  const index = db.transaction(STORE_NAME).store.index("by_participant_session");
  const all = await index.getAll([participantToken, sessionId]);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeEnvelope(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(STORE_NAME, id);
}

export async function incrementAttempts(id: string): Promise<void> {
  const db = await getDb();
  const envelope = await db.get(STORE_NAME, id);
  if (envelope) {
    envelope.attempts += 1;
    await db.put(STORE_NAME, envelope);
  }
}

export async function clearAll(): Promise<void> {
  const db = await getDb();
  await db.clear(STORE_NAME);
}
