import { createHash, randomUUID } from "node:crypto";
import type { ReviewCandidateInput, TrafficEventInput } from "../domain/traffic-event.js";
import { suggestEvaluator } from "../domain/evaluator.js";
import { prisma } from "./client.js";

export async function ingestTrafficEvents(events: TrafficEventInput[]) {
  const accepted: string[] = [];
  const duplicates: string[] = [];
  let sampledOut = 0;
  let limitReached = 0;

  for (const original of events) {
    const policy = await prisma.autopilotPolicy.findUnique({ where: { source: original.source } });
    if (policy?.enabled === false) { sampledOut += 1; continue; }
    let event = policy?.redactPii ? redactTraffic(original) : original;
    const { interactionId, userId, conversationId } = original.metadata;
    const identity = typeof interactionId === "string" && interactionId.trim()
      ? [event.source, userId, conversationId, interactionId]
      : [event.source, event.prompt, event.response];
    const fingerprint = createHash("sha256")
      .update(JSON.stringify(identity))
      .digest("hex");
    if (policy && policy.sampleRate < 1) {
      const bucket = Number.parseInt(fingerprint.slice(0, 8), 16) / 0xffffffff;
      if (bucket >= policy.sampleRate) { sampledOut += 1; continue; }
    }
    const existing = await prisma.trafficEvent.findUnique({ where: { fingerprint }, select: { id: true } });
    if (existing) {
      duplicates.push(existing.id);
      continue;
    }
    if (policy) {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const count = await prisma.datasetCandidate.count({ where: { createdAt: { gte: startOfDay }, trafficEvent: { source: event.source } } });
      if (count >= policy.dailyCandidateLimit) { limitReached += 1; continue; }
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

  return { accepted, duplicates, sampledOut, limitReached };
}

function redactTraffic(event: TrafficEventInput): TrafficEventInput {
  const redact = (value: string) => value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[REDACTED_PHONE]");
  const scrub = (value: unknown): unknown => {
    if (typeof value === "string") return redact(value);
    if (Array.isArray(value)) return value.map(scrub);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrub(item)]));
    return value;
  };
  return { ...event, prompt: redact(event.prompt), response: redact(event.response), metadata: scrub(event.metadata) as Record<string, unknown> };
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
    let evaluatorProposalId: string | null = null;
    if (input.decision === "approve") {
      goldenCaseId = randomUUID();
      evaluatorProposalId = randomUUID();
      const evaluatorDraft = suggestEvaluator(candidate.trafficEvent.prompt, input.referenceAnswer!);
      await tx.goldenCase.create({ data: {
        id: goldenCaseId,
        name: `${candidate.trafficEvent.source}: ${candidate.trafficEvent.prompt.slice(0, 72)}`,
        prompt: candidate.trafficEvent.prompt,
        referenceAnswer: input.referenceAnswer!,
        tagsJson: candidate.trafficEvent.tagsJson,
        createdAt: new Date(),
      } });
      await tx.datasetCandidate.update({ where: { id }, data: { goldenCaseId } });
      await tx.evaluatorProposal.create({ data: {
        id: evaluatorProposalId, goldenCaseId, name: evaluatorDraft.name, description: evaluatorDraft.description,
        rulesJson: JSON.stringify(evaluatorDraft.rules), status: "pending", createdAt: new Date(),
      } });
    }
    return { conflict: false as const, status: input.decision === "approve" ? "approved" : "rejected", goldenCaseId, evaluatorProposalId };
  });
}
