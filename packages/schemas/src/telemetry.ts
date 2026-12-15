import { z } from "zod";

export const LikertValueSchema = z.number().int().min(1).max(7);
export type LikertValue = z.infer<typeof LikertValueSchema>;

export const SurveyResponseSchema = z
  .object({
    itemId: z.string().min(1).max(20),
    value: z.union([LikertValueSchema, z.literal("prefer_not_to_answer")]),
  })
  .strict();
export type SurveyResponse = z.infer<typeof SurveyResponseSchema>;

export const BranchStepSchema = z
  .object({
    nodeId: z.string().min(1).max(50),
    choiceIndex: z.number().int().min(0).max(10),
  })
  .strict();
export type BranchStep = z.infer<typeof BranchStepSchema>;

export const SkipEventSchema = z
  .object({
    nodeId: z.string().min(1).max(50),
    reason: z.enum(["stop_skip", "help_now"]),
  })
  .strict();
export type SkipEvent = z.infer<typeof SkipEventSchema>;

export const TelemetryPayloadSchema = z
  .object({
    sessionParticipantToken: z.string().uuid(),
    surveyResponses: z.array(SurveyResponseSchema).max(50).optional(),
    branchPath: z.array(BranchStepSchema).max(100).optional(),
    skipEvents: z.array(SkipEventSchema).max(20).optional(),
    sgaicSha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();
export type TelemetryPayload = z.infer<typeof TelemetryPayloadSchema>;

export const TelemetryRequestSchema = z
  .object({
    sessionId: z.string().uuid(),
    payload: TelemetryPayloadSchema,
  })
  .strict();
export type TelemetryRequest = z.infer<typeof TelemetryRequestSchema>;
