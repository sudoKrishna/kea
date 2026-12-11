const sessionKey = "kea.workspace.access-token";

export function readWorkspaceToken() {
  return typeof window === "undefined" ? "" : sessionStorage.getItem(sessionKey) ?? "";
}

export function setWorkspaceToken(token: string) {
  if (token) sessionStorage.setItem(sessionKey, token);
  else sessionStorage.removeItem(sessionKey);
  window.location.reload();
}

export function workspaceFetch(url: string, options?: RequestInit) {
  const token = readWorkspaceToken();
  if (!token) return fetch(url, options);
  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.delete("x-kea-review-key");
  return fetch(url, { ...options, headers });
}
