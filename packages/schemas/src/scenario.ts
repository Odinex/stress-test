import { z } from "zod";

export const FiveRTagSchema = z.enum([
  "respond",
  "report",
  "record",
  "rebuke",
  "resource",
  "non_intervention",
]);
export type FiveRTag = z.infer<typeof FiveRTagSchema>;

export const MediaRefSchema = z
  .object({
    type: z.enum(["lottie", "video", "image"]),
    src: z.string().min(1).max(500),
    subtitles: z.string().min(1).max(500).optional(),
    durationSec: z.number().int().positive().max(3600).optional(),
  })
  .strict();
export type MediaRef = z.infer<typeof MediaRefSchema>;

export const ChoiceSchema = z
  .object({
    id: z.string().min(1).max(50),
    label: z.string().min(1).max(300),
    fiveRTag: FiveRTagSchema,
    legalNoForwardWarning: z.boolean().optional(),
    nextNodeId: z.string().min(1).max(50),
  })
  .strict();
export type Choice = z.infer<typeof ChoiceSchema>;

export const ScenarioNodeSchema = z
  .object({
    id: z.string().min(1).max(50),
    kind: z.enum(["content_warning", "scene", "decision", "feedback", "debrief"]),
    title: z.string().min(1).max(200),
    body: z.string().min(1).max(5000),
    media: MediaRefSchema.optional(),
    contentWarning: z.string().min(1).max(500).optional(),
    choices: z.array(ChoiceSchema).max(6).optional(),
    nextNodeId: z.string().min(1).max(50).optional(),
  })
  .strict();
export type ScenarioNode = z.infer<typeof ScenarioNodeSchema>;

export const ScenarioGraphSchema = z
  .object({
    id: z.string().min(1).max(50),
    version: z.string().regex(/^v\d+$/),
    title: z.string().min(1).max(200),
    language: z.literal("bg"),
    entryNodeId: z.string().min(1).max(50),
    nodes: z.array(ScenarioNodeSchema).min(1).max(100),
    clinicalSignOff: z
      .object({
        reviewerOrg: z.string().min(1).max(200),
        signedOffAt: z.string().datetime(),
        scriptSha256: z.string().regex(/^[a-f0-9]{64}$/),
      })
      
      .optional(),
  })
  .strict();
export type ScenarioGraph = z.infer<typeof ScenarioGraphSchema>;
