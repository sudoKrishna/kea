import { randomUUID } from "node:crypto";
import type { EvaluatorDefinition } from "../domain/evaluator.js";
import { prisma } from "./client.js";
import type { EvaluatorRule } from "../domain/evaluator.js";

export async function createEvaluator(id: string, input: Pick<EvaluatorDefinition, "name" | "description" | "rules">) {
  const now = new Date();
  return toEvaluator(await prisma.evaluatorDefinition.create({ data: {
    id, name: input.name, description: input.description, rulesJson: JSON.stringify(input.rules),
    enabled: true, version: 1, createdAt: now, updatedAt: now,
  } }));
}

export async function listEvaluators() {
  return (await prisma.evaluatorDefinition.findMany({ orderBy: [{ updatedAt: "desc" }, { name: "asc" }] })).map(toEvaluator);
}

export async function updateEvaluator(id: string, input: Pick<EvaluatorDefinition, "name" | "description" | "rules">) {
  const result = await prisma.evaluatorDefinition.updateMany({ where: { id }, data: {
    name: input.name, description: input.description, rulesJson: JSON.stringify(input.rules), version: { increment: 1 }, updatedAt: new Date(),
  } });
  if (!result.count) return undefined;
  return toEvaluator(await prisma.evaluatorDefinition.findUniqueOrThrow({ where: { id } }));
}

export async function listEnabledEvaluators() {
  return (await prisma.evaluatorDefinition.findMany({ where: { enabled: true }, orderBy: { name: "asc" } })).map(toEvaluator);
}

export async function listEvaluatorProposals(status = "pending") {
  const rows = await prisma.evaluatorProposal.findMany({ where: status === "all" ? undefined : { status }, include: { goldenCase: { select: { name: true, prompt: true, referenceAnswer: true } } }, orderBy: { createdAt: "desc" } });
  return rows.map((row) => ({ id: row.id, goldenCaseId: row.goldenCaseId, caseName: row.goldenCase.name, prompt: row.goldenCase.prompt, referenceAnswer: row.goldenCase.referenceAnswer, name: row.name, description: row.description, rules: JSON.parse(row.rulesJson) as EvaluatorRule[], status: row.status, createdAt: row.createdAt.toISOString() }));
}

export async function reviewEvaluatorProposal(id: string, decision: "approve" | "reject", overrideRules?: EvaluatorRule[]) {
  return prisma.$transaction(async (tx) => {
    const proposal = await tx.evaluatorProposal.findUnique({ where: { id } });
    if (!proposal) return undefined;
    if (proposal.status !== "pending") return { conflict: true as const };
    const updated = await tx.evaluatorProposal.updateMany({ where: { id, status: "pending" }, data: { status: decision === "approve" ? "approved" : "rejected", reviewedAt: new Date(), ...(overrideRules ? { rulesJson: JSON.stringify(overrideRules) } : {}) } });
    if (!updated.count) return { conflict: true as const };
    if (decision === "reject") return { conflict: false as const, status: "rejected" as const };
    const rules = overrideRules ?? JSON.parse(proposal.rulesJson) as EvaluatorRule[];
    const evaluator = await tx.evaluatorDefinition.create({ data: { id: randomUUID(), name: proposal.name, description: proposal.description, version: 1, rulesJson: JSON.stringify(rules), enabled: true, sourceProposalId: proposal.id, createdAt: new Date(), updatedAt: new Date() } });
    return { conflict: false as const, status: "approved" as const, evaluator: toEvaluator(evaluator) };
  });
}

export async function setEvaluatorEnabled(id: string, enabled: boolean) {
  const result = await prisma.evaluatorDefinition.updateMany({ where: { id }, data: { enabled, updatedAt: new Date() } });
  if (!result.count) return undefined;
  return toEvaluator((await prisma.evaluatorDefinition.findUniqueOrThrow({ where: { id } })));
}

function toEvaluator(row: { id: string; name: string; description: string; version: number; rulesJson: string; enabled: boolean; createdAt: Date; updatedAt: Date; }): EvaluatorDefinition {
  return { id: row.id, name: row.name, description: row.description, version: row.version, rules: JSON.parse(row.rulesJson) as EvaluatorDefinition["rules"], enabled: row.enabled, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

export async function deleteEvaluator(id: string) {
  const result = await prisma.evaluatorDefinition.deleteMany({ where: { id } });
  return result.count === 1;
}
