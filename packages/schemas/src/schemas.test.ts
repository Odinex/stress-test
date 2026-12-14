import { describe, it, expect } from "vitest";
import {
  HelplineConfigSchema,
  ScenarioGraphSchema,
  SessionJoinRequestSchema,
  TelemetryPayloadSchema,
} from "../src/index.js";

describe("strict mode rejects unknown keys", () => {
  it("rejects helpline config with extra property", () => {
    const valid = {
      version: "v1",
      country: "BG",
      entries: [
        {
          id: "116111-voice",
          name: "Национална телефонна линия за деца",
          number: "116111",
          channels: ["voice"],
          availability: [{ label: "24/7" }],
          priority: 1,
          telHref: "tel:116111",
        },
      ],
    };
    const withExtra = { ...valid, studentName: "Ivan" };
    expect(HelplineConfigSchema.safeParse(valid).success).toBe(true);
    expect(HelplineConfigSchema.safeParse(withExtra).success).toBe(false);
  });

  it("rejects telemetry payload with free-text string field", () => {
    const valid = {
      sessionParticipantToken: "550e8400-e29b-41d4-a716-446655440000",
      surveyResponses: [{ itemId: "irma_01", value: 4 }],
    };
    const withFreeText = { ...valid, freeTextComment: "my name is Ivan" };
    expect(TelemetryPayloadSchema.safeParse(valid).success).toBe(true);
    expect(TelemetryPayloadSchema.safeParse(withFreeText).success).toBe(false);
  });

  it("rejects telemetry payload with IP-like field", () => {
    const payload = {
      sessionParticipantToken: "550e8400-e29b-41d4-a716-446655440000",
      ipAddress: "192.168.1.1",
    };
    expect(TelemetryPayloadSchema.safeParse(payload).success).toBe(false);
  });

  it("rejects telemetry payload with email field", () => {
    const payload = {
      sessionParticipantToken: "550e8400-e29b-41d4-a716-446655440000",
      email: "student@school.bg",
    };
    expect(TelemetryPayloadSchema.safeParse(payload).success).toBe(false);
  });
});

describe("SessionJoinRequestSchema", () => {
  it("accepts exactly 6 digits", () => {
    expect(SessionJoinRequestSchema.safeParse({ sessionCode: "123456" }).success).toBe(true);
  });
  it("rejects 4-digit PIN", () => {
    expect(SessionJoinRequestSchema.safeParse({ sessionCode: "1234" }).success).toBe(false);
  });
  it("rejects letters", () => {
    expect(SessionJoinRequestSchema.safeParse({ sessionCode: "12345a" }).success).toBe(false);
  });
  it("rejects 7 digits", () => {
    expect(SessionJoinRequestSchema.safeParse({ sessionCode: "1234567" }).success).toBe(false);
  });
  it("rejects empty string", () => {
    expect(SessionJoinRequestSchema.safeParse({ sessionCode: "" }).success).toBe(false);
  });
});

describe("ScenarioGraphSchema", () => {
  const baseNode = {
    id: "n1",
    kind: "scene" as const,
    title: "Test",
    body: "Body text",
  };
  it("accepts a minimal valid graph", () => {
    const graph = {
      id: "test-scenario",
      version: "v1",
      title: "Test",
      language: "bg" as const,
      entryNodeId: "n1",
      nodes: [baseNode],
    };
    expect(ScenarioGraphSchema.safeParse(graph).success).toBe(true);
  });
  it("rejects graph with unknown top-level key", () => {
    const graph = {
      id: "test",
      version: "v1",
      title: "Test",
      language: "bg" as const,
      entryNodeId: "n1",
      nodes: [baseNode],
      authorEmail: "someone@example.com",
    };
    expect(ScenarioGraphSchema.safeParse(graph).success).toBe(false);
  });
});
