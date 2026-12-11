import "dotenv/config";
import { AsyncLocalStorage } from "node:async_hooks";
import { createPublicKey, verify } from "node:crypto";
import type { RequestHandler } from "express";
import { z } from "zod";

const roleSchema = z.enum(["viewer", "reviewer", "admin", "ingest"]);
const accessSchema = z.object({
  sub: z.string().min(1),
  workspace_id: z.string().min(1),
  role: roleSchema,
  iss: z.string().min(1),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number().finite(),
  iat: z.number().finite(),
  nbf: z.number().finite().optional(),
});
const publicConfigSchema = z.object({
  issuer: z.string().url(),
  audience: z.string().min(1),
  publicKey: z.string().min(1),
  databases: z.record(z.string().min(1), z.url({ protocol: /^postgres(?:ql)?$/ })),
});

type WorkspaceAccess = z.infer<typeof accessSchema>;
const context = new AsyncLocalStorage<WorkspaceAccess>();
const rawPublicConfig = process.env.KEA_PUBLIC_WORKSPACES;
const publicConfig = rawPublicConfig === undefined ? undefined : publicConfigSchema.parse(JSON.parse(rawPublicConfig));
const publicKey = publicConfig ? createPublicKey(publicConfig.publicKey) : undefined;
const databases = new Map(Object.entries(publicConfig?.databases ?? {}));

if (publicConfig) {
  const targets = new Set<string>();
  for (const url of databases.values()) {
    const parsed = new URL(url);
    const target = JSON.stringify([parsed.hostname.toLowerCase(), parsed.port || "5432", decodeURIComponent(parsed.pathname)]);
    if (targets.has(target)) throw new Error("Public workspaces must use separate databases.");
    targets.add(target);
  }
  if (!databases.size || publicKey?.asymmetricKeyType !== "rsa" || (publicKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) {
    throw new Error("Public workspace mode requires a database per workspace and an RSA verification key.");
  }
}

export const publicWorkspaceMode = publicConfig !== undefined;

export function workspaceAccess() {
  return context.getStore();
}

export function workspaceDatabaseUrl() {
  const access = workspaceAccess();
  return access ? databases.get(access.workspace_id) : undefined;
}

function authenticate(header?: string): WorkspaceAccess | undefined {
  if (!publicConfig || !publicKey || !header?.startsWith("Bearer ") || header.length > 8192) return;
  const parts = header.slice(7).split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return;
  const [protectedHeader, payload, signature] = parts as [string, string, string];
  try {
    const tokenHeader = JSON.parse(Buffer.from(protectedHeader, "base64url").toString("utf8"));
    if (tokenHeader?.alg !== "RS256" || tokenHeader?.crit !== undefined) return;
    if (!verify("RSA-SHA256", Buffer.from(`${protectedHeader}.${payload}`), publicKey, Buffer.from(signature, "base64url"))) return;
    const parsed = accessSchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    if (!parsed.success) return;
    const access = parsed.data;
    const now = Date.now() / 1000;
    if (access.iss !== publicConfig.issuer || ![access.aud].flat().includes(publicConfig.audience) ||
        access.exp <= now || access.iat > now + 30 || access.exp - access.iat > 3600 || (access.nbf !== undefined && access.nbf > now) || !databases.has(access.workspace_id)) return;
    return access;
  } catch {
    return undefined;
  }
}

export const requireWorkspaceAccess: RequestHandler = (request, response, next) => {
  if (!publicWorkspaceMode) return next();
  response.set("Cache-Control", "private, no-store");
  response.vary("Authorization");
  const access = authenticate(request.header("authorization"));
  if (!access) {
    response.status(401).json({ error: "A valid workspace access token is required" });
    return;
  }
  const read = request.method === "GET" || request.method === "HEAD";
  const ingestion = request.method === "POST" && request.path === "/traffic/events";
  const adminOnly = request.method === "DELETE";
  const permitted = adminOnly ? access.role === "admin" : ingestion ? access.role === "ingest" :
    access.role === "admin" || access.role === "reviewer" ||
    (access.role === "viewer" && read);
  if (!permitted) {
    response.status(403).json({ error: "This workspace role cannot perform that action" });
    return;
  }
  context.run(access, next);
};
