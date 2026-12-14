import { createHash, randomInt, randomUUID } from "node:crypto";

export const SESSION_CODE_MIN = 0;
export const SESSION_CODE_MAX = 999999;
export const SESSION_TTL_MINUTES = 120;
export const MAX_FAILED_ATTEMPTS = 10;
export const BASE_BACKOFF_MS = 1000;

export interface SessionRecord {
  id: string;
  sessionCodeHash: string;
  gradeTag: string;
  failedAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
  expiresAt: Date;
}

export interface CreateSessionInput {
  gradeTag: string;
  durationMinutes: number;
}

export interface CreateSessionResult {
  sessionId: string;
  code: string;
  joinUrl: string;
  expiresAt: string;
}

export interface JoinSessionResult {
  ok: boolean;
  reason?: "not_found" | "expired" | "locked" | "invalid_code";
  participantToken?: string;
  retryAfterMs?: number;
}

export function generateSessionCode(): string {
  return String(randomInt(SESSION_CODE_MIN, SESSION_CODE_MAX + 1)).padStart(6, "0");
}

export function hashSessionCode(code: string, secret: string): string {
  return createHash("sha256").update(`${secret}:${code}`).digest("hex");
}

export function backoffDelayMs(failedAttempts: number): number {
  return BASE_BACKOFF_MS * 2 ** Math.max(0, failedAttempts - 1);
}

export interface SessionStore {
  createSession(input: CreateSessionInput, codeHash: string, expiresAt: Date): Promise<SessionRecord>;
  findByCodeHash(codeHash: string): Promise<SessionRecord | null>;
  findById(sessionId: string): Promise<SessionRecord | null>;
  recordFailedAttempt(sessionId: string): Promise<{ failedAttempts: number; lockedUntil: Date | null }>;
  resetFailedAttempts(sessionId: string): Promise<void>;
}

export class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, SessionRecord>();
  private byHash = new Map<string, string>();

  async createSession(input: CreateSessionInput, codeHash: string, expiresAt: Date): Promise<SessionRecord> {
    const id = randomUUID();
    const record: SessionRecord = {
      id,
      sessionCodeHash: codeHash,
      gradeTag: input.gradeTag,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: new Date(),
      expiresAt,
    };
    this.sessions.set(id, record);
    this.byHash.set(codeHash, id);
    return record;
  }

  async findByCodeHash(codeHash: string): Promise<SessionRecord | null> {
    const id = this.byHash.get(codeHash);
    if (!id) return null;
    return this.sessions.get(id) ?? null;
  }

  async findById(sessionId: string): Promise<SessionRecord | null> {
    return this.sessions.get(sessionId) ?? null;
  }

  async recordFailedAttempt(sessionId: string): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
    const record = this.sessions.get(sessionId);
    if (!record) throw new Error("session not found");
    record.failedAttempts += 1;
    let lockedUntil: Date | null = null;
    if (record.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      lockedUntil = new Date(Date.now() + backoffDelayMs(record.failedAttempts));
      record.lockedUntil = lockedUntil;
    }
    return { failedAttempts: record.failedAttempts, lockedUntil };
  }

  async resetFailedAttempts(sessionId: string): Promise<void> {
    const record = this.sessions.get(sessionId);
    if (record) {
      record.failedAttempts = 0;
      record.lockedUntil = null;
    }
  }
}
