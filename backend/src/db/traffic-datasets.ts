import { createHash, randomUUID } from "node:crypto";
import type { ReviewCandidateInput, TrafficEventInput } from "../domain/traffic-event.js";
import { prisma } from "./client.js";

export async function ingestTrafficEvents(events: TrafficEventInput[]) {
  const accepted: string[] = [];
  const duplicates: string[] = [];

  for (const event of events) {
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([event.source, event.prompt, event.response]))
      .digest("hex");
    const existing = await prisma.trafficEvent.findUnique({ where: { fingerprint }, select: { id: true } });
    if (existing) {
      duplicates.push(existing.id);
      continue;
    }

    const id = randomUUID();
    try {
      await prisma.$transaction([
        prisma.trafficEvent.create({
          data: {
            id,
            fingerprint,
            source: event.source,
            modelVersion: event.modelVersion,
            prompt: event.prompt,
            response: event.response,
            tagsJson: JSON.stringify(event.tags),
            metadataJson: JSON.stringify(event.metadata),
            createdAt: new Date(),
          },
        }),
        prisma.datasetCandidate.create({ data: { id: randomUUID(), trafficEventId: id, createdAt: new Date() } }),
      ]);
      accepted.push(id);
    } catch (error) {
      // A concurrent duplicate can win after the lookup; treat it as an idempotent retry.
      const concurrent = await prisma.trafficEvent.findUnique({ where: { fingerprint }, select: { id: true } });
      if (!concurrent) throw error;
      duplicates.push(concurrent.id);
    }
  }

  return { accepted, duplicates };
}

export async function listDatasetCandidates(status: string, limit: number, offset: number) {
  const rows = await prisma.datasetCandidate.findMany({
    where: status === "all" ? undefined : { status },
    include: { trafficEvent: true, goldenCase: true },
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: offset,
  });
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    reviewerNote: row.reviewerNote,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    goldenCaseId: row.goldenCaseId,
    createdAt: row.createdAt.toISOString(),
    event: {
      id: row.trafficEvent.id,
      source: row.trafficEvent.source,
      modelVersion: row.trafficEvent.modelVersion,
      prompt: row.trafficEvent.prompt,
      response: row.trafficEvent.response,
      tags: JSON.parse(row.trafficEvent.tagsJson) as string[],
      metadata: JSON.parse(row.trafficEvent.metadataJson) as Record<string, unknown>,
      createdAt: row.trafficEvent.createdAt.toISOString(),
    },
  }));
}

export async function reviewDatasetCandidate(id: string, input: ReviewCandidateInput) {
  return prisma.$transaction(async (tx) => {
    const candidate = await tx.datasetCandidate.findUnique({ where: { id }, include: { trafficEvent: true } });
    if (!candidate) return undefined;
    if (candidate.status !== "pending") return { conflict: true as const };

    const updated = await tx.datasetCandidate.updateMany({ where: { id, status: "pending" }, data: {
      status: input.decision === "approve" ? "approved" : "rejected",
      reviewerNote: input.reviewerNote,
      reviewedAnswer: input.decision === "approve" ? input.referenceAnswer : null,
      reviewedAt: new Date(),
    } });
    if (updated.count !== 1) return { conflict: true as const };

    let goldenCaseId: string | null = null;
    if (input.decision === "approve") {
      goldenCaseId = randomUUID();
      await tx.goldenCase.create({ data: {
        id: goldenCaseId,
        name: `${candidate.trafficEvent.source}: ${candidate.trafficEvent.prompt.slice(0, 72)}`,
        prompt: candidate.trafficEvent.prompt,
        referenceAnswer: input.referenceAnswer!,
        tagsJson: candidate.trafficEvent.tagsJson,
        createdAt: new Date(),
      } });
      await tx.datasetCandidate.update({ where: { id }, data: { goldenCaseId } });
    }
    return { conflict: false as const, status: input.decision === "approve" ? "approved" : "rejected", goldenCaseId };
  });
}
