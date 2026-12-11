import { PrismaClient } from "@prisma/client";
import { publicWorkspaceMode, workspaceDatabaseUrl } from "../security/workspace-access.js";
import { config } from "../config.js";

const globalForPrisma = globalThis as typeof globalThis & {
  keaPrisma?: PrismaClient;
};

const defaultClient =
  globalForPrisma.keaPrisma ??
  new PrismaClient({
    datasources: { db: { url: config.databaseUrl } },
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.keaPrisma = defaultClient;
}

const workspaceClients = new Map<string, PrismaClient>();

function currentClient() {
  if (!publicWorkspaceMode) return defaultClient;
  const url = workspaceDatabaseUrl();
  if (!url) throw new Error("Workspace database access requires an authenticated workspace context.");
  let client = workspaceClients.get(url);
  if (!client) {
    client = new PrismaClient({ datasources: { db: { url } } });
    workspaceClients.set(url, client);
  }
  return client;
}

export const prisma = new Proxy(defaultClient, {
  get(_target, property) {
    const client = currentClient();
    const value: unknown = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export async function disconnectDatabase(): Promise<void> {
  await Promise.all([defaultClient, ...workspaceClients.values()].map((client) => client.$disconnect()));
}
