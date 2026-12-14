import { z } from "zod";

export const HelplineChannelTypeSchema = z.enum(["voice", "chat", "web"]);
export type HelplineChannelType = z.infer<typeof HelplineChannelTypeSchema>;

export const HelplineAvailabilitySchema = z
  .object({
    label: z.string().min(1).max(200),
    hours: z.string().min(1).max(200).optional(),
  })
  .strict();
export type HelplineAvailability = z.infer<typeof HelplineAvailabilitySchema>;

export const HelplineEntrySchema = z
  .object({
    id: z.string().min(1).max(50),
    name: z.string().min(1).max(200),
    number: z.string().min(1).max(20).optional(),
    channels: z.array(HelplineChannelTypeSchema).min(1),
    availability: z.array(HelplineAvailabilitySchema).min(1),
    priority: z.number().int().min(1).max(100),
    telHref: z.string().min(1).max(50),
  })
  .strict();
export type HelplineEntry = z.infer<typeof HelplineEntrySchema>;

export const HelplineConfigSchema = z
  .object({
    version: z.string().regex(/^v\d+$/),
    country: z.literal("BG"),
    verifiedAt: z.string().datetime().optional(),
    verificationNote: z.string().max(500).optional(),
    entries: z.array(HelplineEntrySchema).min(1),
  })
  .strict();
export type HelplineConfig = z.infer<typeof HelplineConfigSchema>;
