import { PrismaClient } from "@prisma/client";
import { config } from "../config.js";

const globalForPrisma = globalThis as typeof globalThis & {
  keaPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.keaPrisma ??
  new PrismaClient({
    datasources: { db: { url: config.databaseUrl } },
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.keaPrisma = prisma;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
