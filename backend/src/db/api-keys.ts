import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "./client.js";

export type ApiKeyKind = "ingest" | "review";
export type ApiKeyCheck = "missing" | "invalid" | "valid";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function equalBytes(left: Buffer, right: Buffer): boolean {
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function checkApiKey(
  kind: ApiKeyKind,
  provided: string | undefined,
  environmentKey: string | undefined,
): Promise<ApiKeyCheck> {
  const stored = await prisma.apiCredential.findUnique({ where: { name: kind } });
  const expectedHash = stored?.secretHash;
  const expectedEnvironmentKey = stored ? undefined : environmentKey;
  if (!expectedHash && !expectedEnvironmentKey) return "missing";
  if (!provided) return "invalid";

  if (expectedHash) {
    return equalBytes(digest(provided), Buffer.from(expectedHash, "hex"))
      ? "valid"
      : "invalid";
  }
  return equalBytes(Buffer.from(provided), Buffer.from(expectedEnvironmentKey!))
    ? "valid"
    : "invalid";
}

export async function rotateApiKeys(): Promise<{
  ingestKey: string;
  reviewKey: string;
  createdAt: string;
}> {
  const ingestKey = `kea_ingest_${randomBytes(32).toString("hex")}`;
  const reviewKey = `kea_review_${randomBytes(32).toString("hex")}`;
  const updatedAt = new Date();

  await prisma.$transaction([
    prisma.apiCredential.upsert({
      where: { name: "ingest" },
      create: { name: "ingest", secretHash: digest(ingestKey).toString("hex"), updatedAt },
      update: { secretHash: digest(ingestKey).toString("hex"), updatedAt },
    }),
    prisma.apiCredential.upsert({
      where: { name: "review" },
      create: { name: "review", secretHash: digest(reviewKey).toString("hex"), updatedAt },
      update: { secretHash: digest(reviewKey).toString("hex"), updatedAt },
    }),
  ]);

  return { ingestKey, reviewKey, createdAt: updatedAt.toISOString() };
}
