import { randomUUID } from "node:crypto";
import type { AutopilotPolicyInput } from "../domain/autopilot.js";
import { prisma } from "./client.js";

export async function listAutopilotPolicies() {
  return (await prisma.autopilotPolicy.findMany({ orderBy: { source: "asc" } }));
}

export async function saveAutopilotPolicy(input: AutopilotPolicyInput) {
  const now = new Date();
  return prisma.autopilotPolicy.upsert({
    where: { source: input.source },
    create: { id: randomUUID(), ...input, updatedAt: now },
    update: { enabled: input.enabled, sampleRate: input.sampleRate, retentionDays: input.retentionDays, dailyCandidateLimit: input.dailyCandidateLimit, redactPii: input.redactPii, updatedAt: now },
  });
}

export async function runAutopilotMaintenance() {
  const policies = await prisma.autopilotPolicy.findMany();
  const activePolicies = policies.filter((policy) => policy.enabled);
  let deletedEvents = 0;
  for (const policy of policies) {
    const cutoff = new Date(Date.now() - policy.retentionDays * 86_400_000);
    const result = await prisma.trafficEvent.deleteMany({ where: { source: policy.source, createdAt: { lt: cutoff } } });
    deletedEvents += result.count;
  }
  const pendingCandidates = activePolicies.length
    ? await prisma.datasetCandidate.count({ where: { status: "pending", trafficEvent: { source: { in: activePolicies.map((policy) => policy.source) } } } })
    : 0;
  return { ranAt: new Date().toISOString(), policiesApplied: activePolicies.length, pendingCandidates, deletedEvents };
}

export async function deleteAutopilotPolicy(id: string) {
  const result = await prisma.autopilotPolicy.deleteMany({ where: { id } });
  return result.count === 1;
}
