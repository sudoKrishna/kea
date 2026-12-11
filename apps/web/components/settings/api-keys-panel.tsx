"use client";

import { workspaceFetch } from "../../lib/workspace-session";
import { Check, Copy, KeyRound, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { apiUrl } from "../dashboard/sidebar";
import { WorkspacePageShell } from "../dashboard/workspace-page-shell";
import { Button, Card } from "../ui/primitives";
import { readWorkspaceApiKeys, saveWorkspaceApiKeys, subscribeToWorkspaceApiKeys, type WorkspaceApiKeys } from "../../lib/api-keys";

export function ApiKeysPanel() {
  const [keys, setKeys] = useState<WorkspaceApiKeys | null>(null);
  const [currentReviewKey, setCurrentReviewKey] = useState("");
  const [revealed, setRevealed] = useState({ ingest: false, review: false });
  const [copied, setCopied] = useState<"ingest" | "review" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Save an existing reviewer key for this browser, or generate a new pair.");

  useEffect(() => {
    const syncKeys = () => {
      const saved = readWorkspaceApiKeys();
      if (saved) {
        setKeys(saved);
        setCurrentReviewKey(saved.reviewKey);
      }
    };
    syncKeys();
    return subscribeToWorkspaceApiKeys(syncKeys);
  }, []);

  function saveReviewerKey() {
    const reviewKey = currentReviewKey.trim();
    if (!reviewKey) return;
    try {
      saveWorkspaceApiKeys({ ingestKey: keys?.ingestKey ?? "", reviewKey });
      setMessage("Reviewer key saved for this browser.");
    } catch {
      setMessage("Browser storage is unavailable.");
    }
  }

  async function generateKeys() {
    if (!currentReviewKey.trim()) {
      setMessage("Enter the current reviewer key from your backend setup first.");
      return;
    }
    if (!window.confirm("Generating new keys immediately invalidates the current ingestion and reviewer keys. Continue?")) return;

    setBusy(true);
    setMessage("Generating and securing workspace keys…");
    try {
      const response = await workspaceFetch(`${apiUrl}/api/v1/settings/api-keys/rotate`, {
        method: "POST",
        headers: { "x-kea-review-key": currentReviewKey },
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
      const nextKeys: WorkspaceApiKeys = { ingestKey: body.ingestKey, reviewKey: body.reviewKey };
      saveWorkspaceApiKeys(nextKeys);
      setKeys(nextKeys);
      setCurrentReviewKey(nextKeys.reviewKey);
      setMessage("Keys generated. Kea review pages now use the new reviewer key automatically.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not generate keys");
    } finally {
      setBusy(false);
    }
  }

  async function copyKey(kind: "ingest" | "review", value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      setMessage("Clipboard access was blocked. Reveal the key and copy it manually.");
    }
  }

  function keyCard(kind: "ingest" | "review", value: string, title: string, description: string) {
    const isIngest = kind === "ingest";
    return (
      <Card key={kind} className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"><KeyRound size={16} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">{title}</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
          </div>
          {value && <Button onClick={() => setRevealed((state) => ({ ...state, [kind]: !state[kind] }))}>{revealed[kind] ? "Hide" : "Reveal"}</Button>}
        </div>
        {value && <div className="mt-4 flex flex-wrap gap-2">
          <input aria-label={`${title} value`} readOnly type={revealed[kind] ? "text" : "password"} value={value} className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground" />
          <Button onClick={() => void copyKey(kind, value)}>{copied === kind ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied === kind ? "Copied" : "Copy"}</Button>
        </div>}
        {!value && <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">Not generated for this browser yet</p>}
        {isIngest && <p className="mt-3 text-[11px] leading-5 text-muted-foreground">Use this only from your server-side traffic sender. Don’t place it in frontend code or a <code>NEXT_PUBLIC_</code> variable.</p>}
      </Card>
    );
  }

  return (
    <WorkspacePageShell
      title="API keys"
      description="Generate one ingestion key and one reviewer key for this Kea workspace. Kea stores only key hashes on the server."
      active="/settings/api-keys"
      loading={busy}
    >
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label htmlFor="current-review-key" className="min-w-52 flex-1 text-sm font-medium">
            Current reviewer key
            <input id="current-review-key" type="password" autoComplete="current-password" value={currentReviewKey} onChange={(event) => setCurrentReviewKey(event.target.value)} className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground" placeholder="Enter your existing reviewer key" />
          </label>
          <Button disabled={busy || !currentReviewKey.trim()} onClick={saveReviewerKey}>
            Save reviewer key
          </Button>
          <Button variant="primary" disabled={busy || !currentReviewKey.trim()} onClick={() => void generateKeys()}>
            <RotateCw size={15} aria-hidden className={busy ? "motion-safe:animate-spin" : undefined} />
            Generate and rotate keys
          </Button>
        </div>
        <p role="status" className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">{message}</p>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        {keyCard("ingest", keys?.ingestKey ?? "", "Traffic ingestion key", "Authorizes your application’s backend to send sampled prompt and response events to Kea.")}
        {keyCard("review", keys?.reviewKey ?? "", "Workspace reviewer key", "Automatically attached by this browser to dataset review, evaluator, calibration, and autopilot pages.")}
      </div>

      <Card className="mt-4 border-dashed p-4 text-xs leading-5 text-muted-foreground">
        The raw keys are stored in this browser only; the backend database keeps hashes. Copy the ingestion key to your application’s server-side secret store. Rotating keys invalidates previous keys immediately. If browser storage is cleared, generate a new pair using the current reviewer key.
      </Card>
    </WorkspacePageShell>
  );
}
