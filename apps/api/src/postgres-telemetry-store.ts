import type { Pool } from "pg";
import type { TelemetryPayload } from "@kbnp/schemas";
import { computeExpiresAt, type TelemetryRecord, type TelemetryStore } from "./telemetry-store.js";

export class PostgresTelemetryStore implements TelemetryStore {
  constructor(private pool: Pool) {}

  async insertTelemetry(sessionId: string, payload: TelemetryPayload): Promise<TelemetryRecord> {
    const res = await this.pool.query(
      `INSERT INTO anonymous_responses
         (session_id, participant_token, survey_responses, branch_path, skip_events, sgaic_sha256, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, session_id, participant_token, survey_responses, branch_path, skip_events, sgaic_sha256, created_at, expires_at`,
      [
        sessionId,
        payload.sessionParticipantToken,
        (payload.surveyResponses ?? [])
          .map((s) => s.value)
          .filter((v): v is number => typeof v === "number"),
        JSON.stringify(payload.branchPath ?? []),
        JSON.stringify(payload.skipEvents ?? []),
        payload.sgaicSha256 ?? null,
        computeExpiresAt(new Date()),
      ],
    );
    return mapRow(res.rows[0]);
  }

  async findByParticipantToken(sessionId: string, participantToken: string): Promise<TelemetryRecord[]> {
    const res = await this.pool.query(
      `SELECT id, session_id, participant_token, survey_responses, branch_path, skip_events, sgaic_sha256, created_at, expires_at
       FROM anonymous_responses
       WHERE session_id = $1 AND participant_token = $2
       ORDER BY created_at DESC`,
      [sessionId, participantToken],
    );
    return res.rows.map(mapRow);
  }
}

function mapRow(row: Record<string, unknown>): TelemetryRecord {
  return {
    id: row.id as string,
    sessionId: row.session_id as string,
    participantToken: row.participant_token as string,
    surveyResponses: (row.survey_responses as unknown[]) ?? [],
    branchPath: (row.branch_path as unknown[]) ?? [],
    skipEvents: (row.skip_events as unknown[]) ?? [],
    sgaicSha256: (row.sgaic_sha256 as string | null) ?? null,
    createdAt: row.created_at as Date,
    expiresAt: row.expires_at as Date,
  };
}
