import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Database } from "bun:sqlite";
import { PrismaClient } from "@prisma/client";

const sourcePath = process.argv[2]
  ? resolve(process.argv[2])
  : fileURLToPath(new URL("../data/kea.sqlite", import.meta.url));
const source = new Database(sourcePath, { readonly: true });
const prisma = new PrismaClient();

function readRows(query) {
  return source.query(query).all().map((row) => {
    const data = Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()),
        value,
      ]),
    );

    if ("createdAt" in data) {
      data.createdAt = new Date(data.createdAt);
    }
    if ("regressed" in data) {
      data.regressed = Boolean(data.regressed);
    }
    return data;
  });
}

try {
  const snapshot = source.transaction(() => ({
    goldenCases: readRows("SELECT * FROM golden_cases"),
    evaluations: readRows("SELECT * FROM evaluation_runs"),
    regressions: readRows("SELECT * FROM regression_runs"),
    comparisons: readRows("SELECT * FROM regression_comparisons"),
  }))();

  const counts = await prisma.$transaction([
    prisma.goldenCase.createMany({ data: snapshot.goldenCases, skipDuplicates: true }),
    prisma.evaluationRun.createMany({ data: snapshot.evaluations, skipDuplicates: true }),
    prisma.regressionRun.createMany({ data: snapshot.regressions, skipDuplicates: true }),
    prisma.regressionComparison.createMany({ data: snapshot.comparisons, skipDuplicates: true }),
  ]);

  const summary = Object.keys(snapshot).map((table, index) => `${table}=${counts[index].count}`);
  console.log(`Imported ${summary.join(", ")}`);
} finally {
  source.close();
  await prisma.$disconnect();
}
