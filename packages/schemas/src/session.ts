import { z } from "zod";

export const SESSION_CODE_REGEX = /^\d{6}$/;

export const SessionJoinRequestSchema = z
  .object({
    sessionCode: z.string().regex(SESSION_CODE_REGEX),
    sessionId: z.string().uuid().optional(),
  })
  .strict();
export type SessionJoinRequest = z.infer<typeof SessionJoinRequestSchema>;

export const CohortGradeSchema = z.enum([
  "grade-7",
  "grade-8",
  "grade-9",
  "grade-10",
  "grade-11",
  "grade-12",
]);
export type CohortGrade = z.infer<typeof CohortGradeSchema>;

export const SessionCreateRequestSchema = z
  .object({
    gradeTag: CohortGradeSchema,
    durationMinutes: z.number().int().min(30).max(240),
  })
  .strict();
export type SessionCreateRequest = z.infer<typeof SessionCreateRequestSchema>;
