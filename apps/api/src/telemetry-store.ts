import { randomUUID } from "node:crypto";
import type { TelemetryPayload } from "@kbnp/schemas";

export interface TelemetryRecord {
  id: string;
  sessionId: string;
  participantToken: string;
  surveyResponses: unknown[];
  branchPath: unknown[];
  skipEvents: unknown[];
  sgaicSha256: string | null;
  createdAt: Date;
  expiresAt: Date;
}

export interface TelemetryStore {
  insertTelemetry(
    sessionId: string,
    payload: TelemetryPayload,
  ): Promise<TelemetryRecord>;
  findByParticipantToken(sessionId: string, participantToken: string): Promise<TelemetryRecord[]>;
}

const RETENTION_MONTHS = 24;

export function computeExpiresAt(createdAt: Date): Date {
  const d = new Date(createdAt);
  d.setMonth(d.getMonth() + RETENTION_MONTHS);
  return d;
}

export class InMemoryTelemetryStore implements TelemetryStore {
  private records: TelemetryRecord[] = [];

  async insertTelemetry(sessionId: string, payload: TelemetryPayload): Promise<TelemetryRecord> {
    const createdAt = new Date();
    const record: TelemetryRecord = {
      id: randomUUID(),
      sessionId,
      participantToken: payload.sessionParticipantToken,
      surveyResponses: payload.surveyResponses ?? [],
      branchPath: payload.branchPath ?? [],
      skipEvents: payload.skipEvents ?? [],
      sgaicSha256: payload.sgaicSha256 ?? null,
      createdAt,
      expiresAt: computeExpiresAt(createdAt),
    };
    this.records.push(record);
    return record;
  }

  async findByParticipantToken(sessionId: string, participantToken: string): Promise<TelemetryRecord[]> {
    return this.records.filter(
      (r) => r.sessionId === sessionId && r.participantToken === participantToken,
    );
  }
}
