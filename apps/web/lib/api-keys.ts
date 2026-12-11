const storageKey = "kea.workspace.api-keys";
const updateEvent = "kea:api-keys-updated";

export type WorkspaceApiKeys = { ingestKey: string; reviewKey: string };

export function readWorkspaceApiKeys(): WorkspaceApiKeys | null {
  if (typeof window === "undefined") return null;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
    if (!value || typeof value !== "object") return null;
    const keys = value as Partial<WorkspaceApiKeys>;
    if (typeof keys.ingestKey !== "string" || typeof keys.reviewKey !== "string") return null;
    return { ingestKey: keys.ingestKey, reviewKey: keys.reviewKey };
  } catch {
    return null;
  }
}

export function saveWorkspaceApiKeys(keys: WorkspaceApiKeys): void {
  window.localStorage.setItem(storageKey, JSON.stringify(keys));
  window.dispatchEvent(new Event(updateEvent));
}

export function subscribeToWorkspaceApiKeys(listener: () => void): () => void {
  window.addEventListener(updateEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(updateEvent, listener);
    window.removeEventListener("storage", listener);
  };
}
