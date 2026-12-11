"use client";

import { GoldenCaseManager } from "./golden-case-manager";
import { readWorkspaceToken, workspaceFetch } from "../../lib/workspace-session";
import { Check, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiUrl } from "../dashboard/sidebar";
import { WorkspacePageShell } from "../dashboard/workspace-page-shell";
import { Button, Card } from "../ui/primitives";
import { sampleTraffic } from "../../lib/sample-workspace";
import { readWorkspaceApiKeys, subscribeToWorkspaceApiKeys } from "../../lib/api-keys";

type Candidate = {
  id: string;
  status: string;
  createdAt: string;
  event: { source: string; modelVersion: string | null; prompt: string; response: string; tags: string[] };
};

export function DatasetReview({ sample = false }: { sample?: boolean }) {
  const [key, setKey] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const hasAccess = !sample && Boolean(key || signedIn);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [sampleCandidates, setSampleCandidates] = useState<Candidate[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("Set up reviewer access in Settings → API keys.");
  const [busy, setBusy] = useState(false);
  const [reviewRevision, setReviewRevision] = useState(0);

  useEffect(() => {
    if (sample) setSampleCandidates(sampleTraffic().slice(0, 3).map((event) => ({
      id: event.id, status: "pending", createdAt: event.createdAt, event,
    })));
    setSignedIn(Boolean(readWorkspaceToken()));
    const syncKey = () => {
      const keys = readWorkspaceApiKeys();
      setKey(keys?.reviewKey ?? "");
    };
    syncKey();
    return subscribeToWorkspaceApiKeys(syncKey);
  }, [sample]);

  const load = useCallback(async () => {
    if (!hasAccess) return;
    setBusy(true);
    try {
      const response = await workspaceFetch(`${apiUrl}/api/v1/dataset-candidates?status=pending&limit=50`, {
        headers: { "x-kea-review-key": key }, cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load candidates");
      setCandidates(body.items as Candidate[]);
      setAnswers(Object.fromEntries((body.items as Candidate[]).map((item) => [item.id, ""])));
      setMessage(`${body.items.length} pending example${body.items.length === 1 ? "" : "s"}`);
    } catch (error) {
      setCandidates([]);
      setMessage(error instanceof Error ? error.message : "API unavailable");
    } finally {
      setBusy(false);
    }
  }, [key, hasAccess]);

  useEffect(() => { if (hasAccess) void load(); }, [hasAccess, load]);

  async function review(candidate: Candidate, decision: "approve" | "reject") {
    if (sample) {
      setSampleCandidates((current) => current.filter((item) => item.id !== candidate.id));
      setMessage(decision === "approve" ? "Sample approved. In live mode, approval creates a golden case." : "Sample rejected. In live mode, rejection keeps it out of the dataset.");
      return;
    }
    if (!hasAccess) return;
    setBusy(true);
    try {
      const response = await workspaceFetch(`${apiUrl}/api/v1/dataset-candidates/${candidate.id}/review`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-kea-review-key": key },
        body: JSON.stringify({ decision, referenceAnswer: answers[candidate.id], reviewerNote: "Reviewed in Kea dataset queue" }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Review failed");
      setCandidates((current) => current.filter((item) => item.id !== candidate.id));
      if (decision === "approve") setReviewRevision((revision) => revision + 1);
      setMessage(decision === "approve" ? `Approved and added as ${body.goldenCaseId}` : "Rejected candidate");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <WorkspacePageShell
      sample={sample}
      title="Review traffic examples"
      description="Turn real user interactions into trusted golden cases. Verify the answer, add a reference response, then approve or reject each candidate."
      active="/datasets"
      loading={busy}
      onRefresh={hasAccess ? () => void load() : undefined}
    >
      <Card className="mb-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-foreground"><ShieldCheck size={17} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="mt-0.5 text-xs text-muted-foreground">{sample ? "Sample review queue" : "Protected review queue"}</p>
          </div>
        </div>
        <p role="status" className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">{sample && message.startsWith("Set up") ? "Sample data · Try reviewing an example. Your actions stay in this demo." : message}</p>
      </Card>

      <div className="mb-7 space-y-4">
        {(sample ? sampleCandidates : hasAccess ? candidates : []).map((candidate) => (
          <Card key={candidate.id} className="p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-accent px-2.5 py-1 font-medium text-accent-foreground">{candidate.event.source}</span>
                {candidate.event.modelVersion && <span>{candidate.event.modelVersion}</span>}
                {candidate.event.tags.map((tag) => <span key={tag} className="rounded-full border border-border px-2.5 py-1">{tag}</span>)}
              </div>
              <time dateTime={candidate.createdAt}>{new Date(candidate.createdAt).toLocaleString()}</time>
            </div>
            <div className="grid gap-5 py-5 md:grid-cols-2">
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">User prompt</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{candidate.event.prompt}</p>
              </section>
              <section className="md:border-l md:border-border md:pl-5">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Model response</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{candidate.event.response}</p>
              </section>
            </div>
            <label htmlFor={`answer-${candidate.id}`} className="block text-sm font-medium">Human-verified reference answer</label>
            <textarea id={`answer-${candidate.id}`} value={answers[candidate.id] ?? ""} onChange={(event) => setAnswers((current) => ({ ...current, [candidate.id]: event.target.value }))} rows={4} className="mt-2 w-full rounded-lg border border-border bg-background p-3 text-sm leading-6 text-foreground placeholder:text-muted-foreground" placeholder="Write the answer you would consider correct…" />
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button onClick={() => void review(candidate, "reject")} disabled={busy}><X size={15} aria-hidden /> Reject</Button>
              <Button variant="primary" onClick={() => void review(candidate, "approve")} disabled={busy || !answers[candidate.id]?.trim()}><Check size={15} aria-hidden /> Approve to dataset</Button>
            </div>
          </Card>
        ))}
        {!busy && hasAccess && candidates.length === 0 && (
          <Card className="border-dashed p-10 text-center">
            <p className="font-medium">Your review queue is clear</p>
            <p className="mt-1 text-sm text-muted-foreground">New sampled traffic will appear here for review.</p>
          </Card>
        )}
      </div>
      {hasAccess && <GoldenCaseManager reviewKey={key} reviewRevision={reviewRevision} />}
    </WorkspacePageShell>
  );
}
