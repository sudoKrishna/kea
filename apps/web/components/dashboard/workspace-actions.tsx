"use client";

import * as Popover from "@radix-ui/react-popover";
import { useEffect, useState } from "react";
import { readWorkspaceToken, setWorkspaceToken, workspaceFetch } from "../../lib/workspace-session";
import { apiUrl } from "./sidebar";
import { Bell, UserRound } from "lucide-react";
import { Button } from "../ui/primitives";

const panelClass = "z-50 w-56 rounded-lg border border-border bg-card p-3 text-sm text-card-foreground shadow-lg";

export function WorkspaceActions() {
  const [session, setSession] = useState<{ workspaceId: string; role: string }>();
  const [token, setToken] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!readWorkspaceToken()) return;
    setSignedIn(true);
    const controller = new AbortController();
    workspaceFetch(`${apiUrl}/api/v1/workspace/session`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Session unavailable.");
        setSession(await response.json());
      }).catch(() => { if (!controller.signal.aborted) setError("Session unavailable. Sign out and reconnect."); });
    return () => controller.abort();
  }, []);

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button className="size-9 px-0" aria-label="Notifications">
            <Bell size={17} aria-hidden />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={8} className={panelClass} aria-label="Notifications">
            <p className="font-medium">Notifications</p>
            <p className="mt-1 text-muted-foreground">No notifications yet.</p>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button className="size-9 px-0" aria-label="Account">
            <UserRound size={17} aria-hidden />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={8} className={panelClass} aria-label="Account">
            <p className="font-medium">Account</p>
            {session && <p className="mt-1 break-words text-muted-foreground">{session.workspaceId} · {session.role}</p>}
            {signedIn ? (
              <Button className="mt-3" onClick={() => setWorkspaceToken("")}>Sign out</Button>
            ) : (
              <form className="mt-2 space-y-2" onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                setError("");
                try {
                  const response = await fetch(`${apiUrl}/api/v1/workspace/session`, {
                    headers: { Authorization: `Bearer ${token.trim()}` },
                    cache: "no-store",
                    signal: AbortSignal.timeout(10000),
                  });
                  const result = await response.json();
                  if (!response.ok || !result.workspaceId || result.role === "ingest") throw new Error("A valid user workspace token is required.");
                  setWorkspaceToken(token.trim());
                } catch (failure) {
                  setError(failure instanceof Error ? failure.message : "Could not connect.");
                } finally {
                  setBusy(false);
                }
              }}>
                <label className="block text-xs text-muted-foreground">Workspace access token
                  <input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} className="mt-1 w-full rounded border border-solid border-border bg-background p-2 text-foreground" />
                </label>
                <Button type="submit" disabled={busy || !token.trim()}>Connect</Button>
              </form>
            )}
            {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
