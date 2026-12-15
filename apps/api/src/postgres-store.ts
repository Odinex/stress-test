import type { Pool } from "pg";
import type { SessionRecord, SessionStore } from "./session-store.js";
import { backoffDelayMs, isHardLocked, shouldLock } from "./session-store.js";

const MAX_DB_ATTEMPTS = 20;

export class PostgresSessionStore implements SessionStore {
  constructor(private pool: Pool) {}

  async createSession(
    input: { gradeTag: string; durationMinutes: number },
    codeHash: string,
    expiresAt: Date,
  ): Promise<SessionRecord> {
    const res = await this.pool.query(
      `INSERT INTO sessions (session_code_hash, grade_tag, expires_at)
       VALUES ($1, $2, $3)
       RETURNING id, session_code_hash, grade_tag, failed_attempts, locked_until, created_at, expires_at`,
      [codeHash, input.gradeTag, expiresAt],
    );
    return mapRow(res.rows[0]);
  }

  async findActiveByCodeHash(codeHash: string): Promise<SessionRecord | null> {
    const res = await this.pool.query(
      `SELECT id, session_code_hash, grade_tag, failed_attempts, locked_until, created_at, expires_at
       FROM sessions
       WHERE session_code_hash = $1 AND expires_at > now()
       ORDER BY created_at DESC
       LIMIT 1`,
      [codeHash],
    );
    if (res.rows.length === 0) return null;
    return mapRow(res.rows[0]);
  }

  async findById(sessionId: string): Promise<SessionRecord | null> {
    const res = await this.pool.query(
      `SELECT id, session_code_hash, grade_tag, failed_attempts, locked_until, created_at, expires_at
       FROM sessions WHERE id = $1`,
      [sessionId],
    );
    if (res.rows.length === 0) return null;
    return mapRow(res.rows[0]);
  }

  async recordFailedAttempt(sessionId: string): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
    const res = await this.pool.query(
      `UPDATE sessions
       SET failed_attempts = LEAST(failed_attempts + 1, $2)
       WHERE id = $1
       RETURNING failed_attempts, expires_at`,
      [sessionId, MAX_DB_ATTEMPTS],
    );
    const row = res.rows[0];
    const failedAttempts = row.failed_attempts as number;
    const expiresAt = row.expires_at as Date;

    let lockedUntil: Date | null = null;
    if (isHardLocked(failedAttempts)) {
      lockedUntil = expiresAt;
    } else if (shouldLock(failedAttempts)) {
      lockedUntil = new Date(Date.now() + backoffDelayMs(failedAttempts));
    }

    if (lockedUntil) {
      await this.pool.query(
        `UPDATE sessions SET locked_until = $2 WHERE id = $1`,
        [sessionId, lockedUntil],
      );
    }

    return { failedAttempts, lockedUntil };
  }

  async resetFailedAttempts(sessionId: string): Promise<void> {
    await this.pool.query(
      `UPDATE sessions SET failed_attempts = 0, locked_until = NULL WHERE id = $1`,
      [sessionId],
    );
  }
}

function mapRow(row: Record<string, unknown>): SessionRecord {
  return {
    id: row.id as string,
    sessionCodeHash: row.session_code_hash as string,
    gradeTag: row.grade_tag as string,
    failedAttempts: row.failed_attempts as number,
    lockedUntil: (row.locked_until as Date | null) ?? null,
    createdAt: row.created_at as Date,
    expiresAt: row.expires_at as Date,
  };
}
