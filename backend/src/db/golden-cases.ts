import type { CreateGoldenCase, GoldenCase } from "../domain/golden-case.js";
import { prisma } from "./client.js";

export async function createGoldenCase(
  id: string,
  input: CreateGoldenCase,
): Promise<GoldenCase> {
  const row = await prisma.goldenCase.create({
    data: {
      id,
      name: input.name,
      prompt: input.prompt,
      referenceAnswer: input.referenceAnswer,
      tagsJson: JSON.stringify(input.tags),
      createdAt: new Date(),
    },
  });

  return toGoldenCase(row);
}

export async function listGoldenCases(
  limit: number,
  offset: number,
): Promise<GoldenCase[]> {
  const rows = await prisma.goldenCase.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: offset,
  });

  return rows.map(toGoldenCase);
}

export async function getGoldenCaseById(
  id: string,
): Promise<GoldenCase | undefined> {
  const row = await prisma.goldenCase.findUnique({ where: { id } });
  return row ? toGoldenCase(row) : undefined;
}

export async function updateGoldenCase(id: string, input: Pick<CreateGoldenCase, "name" | "tags">) {
  const result = await prisma.goldenCase.updateMany({ where: { id }, data: {
    name: input.name, tagsJson: JSON.stringify(input.tags),
  } });
  return result.count === 1;
}

export async function deleteGoldenCase(id: string) {
  const result = await prisma.goldenCase.deleteMany({ where: { id } });
  return result.count === 1;
}

function toGoldenCase(row: {
  id: string;
  name: string;
  prompt: string;
  referenceAnswer: string;
  tagsJson: string;
  createdAt: Date;
}): GoldenCase {
  return {
    id: row.id,
    name: row.name,
    prompt: row.prompt,
    referenceAnswer: row.referenceAnswer,
    tags: JSON.parse(row.tagsJson) as string[],
    createdAt: row.createdAt.toISOString(),
  };
}
