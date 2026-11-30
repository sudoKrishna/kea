import { z } from "zod";

export const createGoldenCaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  prompt: z.string().trim().min(1).max(12_000),
  referenceAnswer: z.string().trim().min(1).max(50_000),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

export type CreateGoldenCase = z.infer<typeof createGoldenCaseSchema>;

export type GoldenCase = CreateGoldenCase & {
  id: string;
  createdAt: string;
};
