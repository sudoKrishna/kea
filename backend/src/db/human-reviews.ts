import { randomUUID } from "node:crypto";
import type { HumanReviewInput } from "../domain/human-review.js";
import { prisma } from "./client.js";

export async function saveHumanReview(evaluationRunId: string, input: HumanReviewInput) {
  const scores = Object.values(input.dimensions);
  const overallScore = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  const review = await prisma.humanReview.upsert({
    where: { evaluationRunId_reviewerId: { evaluationRunId, reviewerId: input.reviewerId } },
    create: { id: randomUUID(), evaluationRunId, reviewerId: input.reviewerId, overallScore, dimensionScoresJson: JSON.stringify(input.dimensions), notes: input.notes, createdAt: new Date() },
    update: { overallScore, dimensionScoresJson: JSON.stringify(input.dimensions), notes: input.notes, createdAt: new Date() },
  });
  return { id: review.id, evaluationRunId, reviewerId: review.reviewerId, overallScore: review.overallScore, dimensions: input.dimensions, notes: review.notes, createdAt: review.createdAt.toISOString() };
}

export async function getReviewCalibration(limit: number) {
  const reviews = await prisma.humanReview.findMany({
    include: { evaluationRun: { select: { overallScore: true, resultJson: true } } },
    orderBy: { createdAt: "desc" }, take: limit,
  });
  const paired = reviews.filter((review) => review.evaluationRun.overallScore !== null);
  const meanAbsoluteError = paired.length
    ? paired.reduce((sum, review) => sum + Math.abs(review.overallScore - review.evaluationRun.overallScore!), 0) / paired.length
    : null;
  const withinOnePoint = paired.length
    ? paired.filter((review) => Math.abs(review.overallScore - review.evaluationRun.overallScore!) <= 1).length / paired.length
    : null;
  const dimensionNames = ["correctness", "helpfulness", "safety", "faithfulness"] as const;
  const dimensionErrors = Object.fromEntries(dimensionNames.map((name) => [name, [] as number[]])) as Record<(typeof dimensionNames)[number], number[]>;
  for (const review of reviews) {
    if (!review.evaluationRun.resultJson) continue;
    const stored = JSON.parse(review.evaluationRun.resultJson) as { aggregate?: { dimensions?: Record<string, { score: number }> }; dimensions?: Record<string, { score: number }> };
    const judgeDimensions = stored.aggregate?.dimensions ?? stored.dimensions;
    const humanDimensions = JSON.parse(review.dimensionScoresJson) as Record<string, number>;
    for (const name of dimensionNames) {
      const judgeDimension = judgeDimensions?.[name];
      if (judgeDimension && typeof humanDimensions[name] === "number") dimensionErrors[name].push(Math.abs(judgeDimension.score - humanDimensions[name]));
    }
  }
  const dimensionMae = Object.fromEntries(dimensionNames.map((name) => [name, dimensionErrors[name].length ? dimensionErrors[name].reduce((sum, value) => sum + value, 0) / dimensionErrors[name].length : null]));
  return { reviewedRuns: reviews.length, pairedRuns: paired.length, meanAbsoluteError, withinOnePointAgreement: withinOnePoint, dimensionMae };
}
