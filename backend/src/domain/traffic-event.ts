import { z } from "zod";

export const trafficEventSchema = z.object({
  source: z.string().trim().min(1).max(120),
  modelVersion: z.string().trim().max(120).optional(),
  prompt: z.string().trim().min(1).max(12_000),
  response: z.string().trim().min(1).max(50_000),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export const trafficBatchSchema = z.object({
  events: z.array(trafficEventSchema).min(1).max(100),
});

export const reviewCandidateSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reviewerNote: z.string().trim().max(2_000).optional(),
  referenceAnswer: z.string().trim().min(1).max(50_000).optional(),
}).refine((value) => value.decision !== "approve" || Boolean(value.referenceAnswer?.trim()), {
  message: "An approved candidate needs a human-verified referenceAnswer",
  path: ["referenceAnswer"],
});

export type TrafficEventInput = z.infer<typeof trafficEventSchema>;
export type ReviewCandidateInput = z.infer<typeof reviewCandidateSchema>;
