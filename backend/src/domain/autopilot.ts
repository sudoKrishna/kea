import { z } from "zod";

export const autopilotPolicySchema = z.object({
  source: z.string().trim().min(1).max(120),
  enabled: z.boolean().default(true),
  sampleRate: z.number().min(0.01).max(1).default(1),
  retentionDays: z.number().int().min(1).max(3650).default(90),
  dailyCandidateLimit: z.number().int().min(1).max(1_000_000).default(500),
  redactPii: z.boolean().default(true),
});
export type AutopilotPolicyInput = z.infer<typeof autopilotPolicySchema>;
