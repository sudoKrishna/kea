import { z } from "zod";

const dimension = z.number().int().min(1).max(5);
export const humanReviewSchema = z.object({
  reviewerId: z.string().trim().min(1).max(120),
  dimensions: z.object({ correctness: dimension, helpfulness: dimension, safety: dimension, faithfulness: dimension }),
  notes: z.string().trim().max(4000).optional(),
});
export type HumanReviewInput = z.infer<typeof humanReviewSchema>;
