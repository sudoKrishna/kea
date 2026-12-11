"use client";

import { readWorkspaceToken, workspaceFetch } from "../../lib/workspace-session";
import { useCallback, useEffect, useState } from "react";
import { Button, Card } from "../ui/primitives";
import { SampleControl } from "./sample-control";
import { apiUrl } from "../dashboard/sidebar";
import { WorkspacePageShell } from "../dashboard/workspace-page-shell";
import { readWorkspaceApiKeys, subscribeToWorkspaceApiKeys } from "../../lib/api-keys";

type Section = "evaluators" | "reviews" | "experiments" | "autopilot";
type Evaluator = { id: string; name: string; version: number; enabled: boolean; description: string; rules: unknown[] };
type GoldenCase = { id: string; name: string };
type Proposal = { id: string; caseName: string; prompt: string; referenceAnswer: string; name: string; description: string; rules: unknown[] };
type Evaluation = { id: string; status: string; input: { prompt: string; candidateResponse: string }; overallScore: number | null };
type Policy = { id: string; source: string; enabled: boolean; sampleRate: number; retentionDays: number; dailyCandidateLimit: number; redactPii: boolean };
type ExperimentResult = { id: string; status: string; baselineVersion: string; candidateVersion: string; baselineAverage: number | null; candidateAverage: number | null; baselineAvgLatencyMs: number | null; candidateAvgLatencyMs: number | null; baselineAvgCostUsd: number | null; candidateAvgCostUsd: number | null; comparedCases: number; uncoveredCases: number; regressionCount: number };
type ControlData = { evaluators?: Evaluator[]; proposals?: Proposal[]; cases?: GoldenCase[]; draft?: { name: string; description: string; rules: unknown[] }; calibration?: { reviewedRuns?: number; pairedRuns?: number; meanAbsoluteError?: number | null; withinOnePointAgreement?: number | null; dimensionMae?: Record<string, number | null> }; evaluations?: Evaluation[]; policies?: Policy[]; result?: unknown };

export function ControlPanel({ section: rawSection, sample = false }: { section: string; sample?: boolean }) {
  const section = ( ["evaluators", "reviews", "experiments", "autopilot"].includes(rawSection) ? rawSection : "evaluators") as Section;
  const [key, setKey] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const hasAccess = !sample && Boolean(key || signedIn);
  const [data, setData] = useState<ControlData>({});
  const [message, setMessage] = useState("Set up reviewer access in Settings → API keys.");
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<{ id?: string; name: string; description: string; rules: string }>();
  const [editorError, setEditorError] = useState("");
  const [baseline, setBaseline] = useState("");
  const [candidate, setCandidate] = useState("");
  const [costLimit, setCostLimit] = useState("");
  const [latencyLimit, setLatencyLimit] = useState("");
  const [policyEditor, setPolicyEditor] = useState<Policy>();
  const [reviewerId, setReviewerId] = useState("");
  const [reviewTarget, setReviewTarget] = useState("");
  const [proposalRules, setProposalRules] = useState<Record<string, string>>({});
  const [dimensions, setDimensions] = useState({ correctness: 3, helpfulness: 3, safety: 3, faithfulness: 3 });

  useEffect(() => {
    setSignedIn(Boolean(readWorkspaceToken()));
    const syncKey = () => {
      const keys = readWorkspaceApiKeys();
      setKey(keys?.reviewKey ?? "");
    };
    syncKey();
    return subscribeToWorkspaceApiKeys(syncKey);
  }, []);

  const api = useCallback(async (path: string, method = "GET", body?: unknown) => {
    const response = await workspaceFetch(`${apiUrl}${path}`, { method, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(key ? { "x-kea-review-key": key } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    return result;
  }, [key]);

  const load = useCallback(async () => {
    if (section !== "experiments" && !hasAccess) return;
    setBusy(true);
    try {
      if (section === "evaluators") {
        const [evaluators, proposals, cases] = await Promise.all([api("/api/v1/evaluators"), api("/api/v1/evaluator-proposals"), workspaceFetch(`${apiUrl}/api/v1/golden-cases`).then((r) => r.json())]);
        setData((current) => ({ ...current, evaluators: evaluators.items, proposals: proposals.items, cases: cases.items }));
        setProposalRules((current) => Object.fromEntries(proposals.items.map((proposal: Proposal) => [proposal.id, current[proposal.id] ?? JSON.stringify(proposal.rules, null, 2)])));
      } else if (section === "reviews") {
        const [calibration, evaluations] = await Promise.all([api("/api/v1/reviews/calibration"), api("/api/v1/evaluations?limit=30")]);
        setData((current) => ({ ...current, calibration, evaluations: evaluations.items.filter((item: Evaluation) => item.status === "succeeded") }));
      } else if (section === "autopilot") {
        const policies = await api("/api/v1/autopilot/policies");
        setData((current) => ({ ...current, policies: policies.items }));
      }
      setMessage("Data refreshed");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load data"); }
    finally { setBusy(false); }
  }, [api, hasAccess, section]);

  useEffect(() => { if (!sample && hasAccess) void load(); }, [section, hasAccess, load, sample]);

  async function act(task: () => Promise<unknown>) {
    setBusy(true);
    try { const result = await task(); setData((current) => ({ ...current, result })); setMessage("Completed successfully"); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Action failed"); }
    finally { setBusy(false); }
  }

  const titles: Record<Section, string> = { evaluators: "Evaluator studio", reviews: "Judge calibration", experiments: "Version experiments", autopilot: "Traffic autopilot" };
  const experimentResult = data.result && typeof data.result === "object" && "baselineVersion" in data.result ? data.result as ExperimentResult : undefined;
  return (
    <WorkspacePageShell
      sample={sample}
      title={titles[section]}
      description="Build evaluators, review judge quality, compare model versions, and manage traffic-driven updates."
      active={`/control/${section}`}
      loading={busy}
      onRefresh={hasAccess ? () => void load() : undefined}
    >
        {sample && <SampleControl section={section} />}
        {!sample && !hasAccess && <Card className="p-5 text-sm">Connect a workspace to manage your own {titles[section].toLowerCase()} data.</Card>}
        {hasAccess && <>
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm">
          <span role="status" className="w-full text-xs text-muted-foreground">{message}</span>
        </div>

        {section === "evaluators" && <section className="mt-5 space-y-4">
          {(data.proposals ?? []).map((proposal) => <article key={proposal.id} className="rounded-xl border border-border bg-card text-card-foreground shadow-sm p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">New autopilot draft · {proposal.caseName}</p><h2 className="mt-2 font-semibold">{proposal.name}</h2><p className="mt-1 text-sm text-muted-foreground">{proposal.description}</p></div><div className="flex gap-2"><button disabled={busy} onClick={() => void act(() => api(`/api/v1/evaluator-proposals/${proposal.id}/review`, "POST", { decision: "reject" }))} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">Reject</button><button disabled={busy} onClick={() => void act(() => api(`/api/v1/evaluator-proposals/${proposal.id}/review`, "POST", { decision: "approve", rules: JSON.parse(proposalRules[proposal.id] ?? JSON.stringify(proposal.rules)) }))} className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition border border-solid border-[color:var(--blue-border)] hover:bg-[var(--blue-border)] disabled:cursor-not-allowed disabled:opacity-50">Approve and enable</button></div></div><p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prompt</p><p className="mt-1 text-sm">{proposal.prompt}</p><p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Verified answer</p><p className="mt-1 text-sm">{proposal.referenceAnswer}</p><label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Edit deterministic rules (JSON)</label><textarea value={proposalRules[proposal.id] ?? JSON.stringify(proposal.rules, null, 2)} onChange={(event) => setProposalRules((current) => ({ ...current, [proposal.id]: event.target.value }))} rows={5} className="mt-2 w-full rounded-lg border border-border bg-background p-3 font-mono text-xs text-foreground" /></article>)}
          <div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm p-5"><h2 className="font-semibold">Draft a deterministic evaluator from a golden case</h2><p className="mt-1 text-sm text-muted-foreground">Kea suggests checks; inspect them before saving.</p><div className="mt-3 flex flex-wrap gap-2"><select id="golden-case" className="h-10 min-w-64 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"><option value="">Choose a golden case</option>{(data.cases ?? []).map((item: GoldenCase) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button disabled={busy} onClick={() => { const id = (document.getElementById("golden-case") as HTMLSelectElement).value; void act(async () => { const draft = await api("/api/v1/evaluators/suggest", "POST", { goldenCaseId: id }); setData((current) => ({ ...current, draft })); return draft; }); }} className="inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition border border-solid border-[color:var(--blue-border)] hover:bg-[var(--blue-border)] disabled:cursor-not-allowed disabled:opacity-50">Generate suggestion</button></div>{data.draft && <div className="mt-4 border-t border-border pt-4"><pre className="overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(data.draft, null, 2)}</pre><button onClick={() => void act(() => api("/api/v1/evaluators", "POST", data.draft))} className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition border border-solid border-[color:var(--blue-border)] hover:bg-[var(--blue-border)] disabled:cursor-not-allowed disabled:opacity-50">Save and enable checks</button></div>}</div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Evaluators</h2>
            <Button variant="primary" disabled={busy} onClick={() => {
              setEditorError("");
              setEditor({ name: "", description: "", rules: '[{"type":"valid_json"}]' });
            }}>New evaluator</Button>
          </div>

          {editor && (
            <Card className="p-5">
              <form className="space-y-3" onSubmit={(event) => {
                event.preventDefault();
                setEditorError("");
                let rules: unknown;
                try {
                  rules = JSON.parse(editor.rules);
                } catch {
                  setEditorError("Enter valid JSON for the evaluator rules.");
                  return;
                }
                if (!Array.isArray(rules) || rules.length < 1 || rules.length > 30) {
                  setEditorError("Enter an array containing 1 to 30 rules.");
                  return;
                }
                void act(async () => {
                  try {
                    const result = await api(editor.id ? `/api/v1/evaluators/${editor.id}` : "/api/v1/evaluators", editor.id ? "PUT" : "POST", {
                      name: editor.name, description: editor.description, rules,
                    });
                    setEditor(undefined);
                    return result;
                  } catch (error) {
                    setEditorError(error instanceof Error ? error.message : "Could not save evaluator.");
                    throw error;
                  }
                });
              }}>
                <h3 className="font-semibold">{editor.id ? "Edit evaluator" : "Create evaluator"}</h3>
                <label className="block text-sm">Name
                  <input required maxLength={120} value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })} className="mt-1 block w-full rounded-lg border border-solid border-border bg-background p-2" />
                </label>
                <label className="block text-sm">Description
                  <textarea required maxLength={1000} value={editor.description} onChange={(event) => setEditor({ ...editor, description: event.target.value })} className="mt-1 block w-full rounded-lg border border-solid border-border bg-background p-2" />
                </label>
                <label className="block text-sm">Rules (JSON)
                  <textarea required rows={6} value={editor.rules} onChange={(event) => setEditor({ ...editor, rules: event.target.value })} className="mt-1 block w-full rounded-lg border border-solid border-border bg-background p-2 font-mono text-xs" />
                </label>
                {editorError && <p role="alert" className="text-sm text-destructive">{editorError}</p>}
                <div className="flex justify-end gap-2">
                  <Button disabled={busy} onClick={() => setEditor(undefined)}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={busy || !editor.name.trim() || !editor.description.trim()}>
                    {editor.id ? "Save new version" : "Create evaluator"}
                  </Button>
                </div>
              </form>
            </Card>
          )}
          {(data.evaluators ?? []).map((item) => (
            <Card key={item.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-medium">{item.name} <span className="text-xs text-muted-foreground">v{item.version}</span></h3>
                  <p className="mt-1 text-sm text-muted-foreground">{item.description} · {item.rules.length} rules · {item.enabled ? "Enabled" : "Disabled"}</p>
                </div>
                <div className="flex gap-2">
                  <Button disabled={busy} onClick={() => {
                    setEditorError("");
                    setEditor({ id: item.id, name: item.name, description: item.description, rules: JSON.stringify(item.rules, null, 2) });
                  }}>Edit</Button>
                  <Button disabled={busy} onClick={() => void act(() => api(`/api/v1/evaluators/${item.id}`, "PATCH", { enabled: !item.enabled }))}>
                    {item.enabled ? "Disable" : "Enable"}
                  </Button>
                  <Button disabled={busy} className="text-destructive" onClick={() => {
                    if (window.confirm(`Permanently delete “${item.name}”? Existing evaluation results will stay in the run history.`)) {
                      void act(() => api(`/api/v1/evaluators/${item.id}`, "DELETE", { confirm: item.id }));
                    }
                  }}>Delete</Button>
                </div>
              </div>
            </Card>
          ))}

        </section>}

        {section === "experiments" && <section className="mt-5 rounded-xl border border-border bg-card text-card-foreground shadow-sm p-5"><h2 className="font-semibold">Compare versions on the golden dataset</h2><p className="mt-1 text-sm text-muted-foreground">Evaluations must already exist for both versions. Send candidateLatencyMs and candidateCostUsd with each evaluation to compare model metrics. Cost and latency caps are optional regression gates.</p><div className="mt-4 grid gap-3 md:grid-cols-2"><input value={baseline} onChange={(e) => setBaseline(e.target.value)} placeholder="Baseline version" className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"/><input value={candidate} onChange={(e) => setCandidate(e.target.value)} placeholder="Candidate version" className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"/><input value={costLimit} onChange={(e) => setCostLimit(e.target.value)} placeholder="Max cost increase % (optional)" className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"/><input value={latencyLimit} onChange={(e) => setLatencyLimit(e.target.value)} placeholder="Max latency increase % (optional)" className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"/></div><button disabled={busy || !baseline || !candidate} onClick={() => void act(() => api("/api/v1/regressions", "POST", { baselineVersion: baseline, candidateVersion: candidate, ...(costLimit ? { maxCostIncreasePercent: Number(costLimit) } : {}), ...(latencyLimit ? { maxLatencyIncreasePercent: Number(latencyLimit) } : {}) }))} className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition border border-solid border-[color:var(--blue-border)] hover:bg-[var(--blue-border)] disabled:cursor-not-allowed disabled:opacity-50">Run comparison</button>{experimentResult && <div className="mt-5 border-t pt-5"><div className="flex flex-wrap items-center justify-between gap-3"><p className="font-medium">{experimentResult.baselineVersion} → {experimentResult.candidateVersion}</p><span className={`border px-3 py-1 text-xs font-semibold uppercase ${experimentResult.status === "regressed" ? "border-transparent bg-[var(--danger-soft)] text-[var(--danger-text)]" : experimentResult.status === "incomplete" ? "border-transparent bg-[var(--warning-soft)] text-[var(--warning-text)]" : "border-transparent bg-[var(--success-soft)] text-[var(--success-text)]"}`}>{experimentResult.status}</span></div><p className="mt-2 text-xs text-muted-foreground">{experimentResult.comparedCases} cases compared · {experimentResult.uncoveredCases} not covered · {experimentResult.regressionCount} regressions</p><div className="mt-4 grid gap-3 md:grid-cols-3">{[["Quality score", experimentResult.baselineAverage, experimentResult.candidateAverage], ["Avg. model latency", experimentResult.baselineAvgLatencyMs, experimentResult.candidateAvgLatencyMs], ["Avg. judge cost", experimentResult.baselineAvgCostUsd, experimentResult.candidateAvgCostUsd]].map(([label, before, after]) => <div key={String(label)} className="rounded-lg border border-border bg-background p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-sm">{before === null ? "—" : Number(before).toFixed(3)} <span className="px-1 text-muted-foreground">→</span> {after === null ? "—" : Number(after).toFixed(3)}</p></div>)}</div></div>}</section>}

        {section === "reviews" && <section className="mt-5 space-y-4"><div className="grid gap-3 md:grid-cols-3">{Object.entries(data.calibration ?? {}).filter(([, value]) => typeof value === "number").map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-card text-card-foreground shadow-sm p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-xl font-semibold">{typeof value === "number" ? value.toFixed(2) : String(value ?? "—")}</p></div>)}</div><div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm p-5"><label className="block text-sm font-medium">Reviewer name or ID<input value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3 text-foreground" placeholder="e.g. krishna"/></label><label className="mt-4 block text-sm font-medium">Evaluation to review<select value={reviewTarget} onChange={(e) => setReviewTarget(e.target.value)} className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3 text-foreground"><option value="">Choose completed evaluation</option>{(data.evaluations ?? []).map((item) => <option key={item.id} value={item.id}>{item.input.prompt.slice(0, 100)} · score {item.overallScore?.toFixed(1)}</option>)}</select></label>{data.evaluations?.find((item) => item.id === reviewTarget) && <div className="mt-4 grid gap-4 border-y border-border py-4 md:grid-cols-2"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prompt</p><p className="mt-2 whitespace-pre-wrap text-sm">{data.evaluations.find((item) => item.id === reviewTarget)?.input.prompt}</p></div><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Model answer</p><p className="mt-2 whitespace-pre-wrap text-sm">{data.evaluations.find((item) => item.id === reviewTarget)?.input.candidateResponse}</p></div></div>}<div className="mt-4 grid gap-3 sm:grid-cols-2">{Object.entries(dimensions).map(([name, score]) => <label key={name} className="text-sm capitalize">{name}: {score}/5<input type="range" min="1" max="5" value={score} onChange={(e) => setDimensions((current) => ({ ...current, [name]: Number(e.target.value) }))} className="mt-2 block w-full"/></label>)}</div><button disabled={busy || !reviewTarget || !reviewerId} onClick={() => void act(() => api(`/api/v1/evaluations/${reviewTarget}/reviews`, "POST", { reviewerId, dimensions }))} className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition border border-solid border-[color:var(--blue-border)] hover:bg-[var(--blue-border)] disabled:cursor-not-allowed disabled:opacity-50">Submit human score</button></div></section>}

        {section === "autopilot" && <section className="mt-5 space-y-4">
          <Card className="p-5">
            <form key={policyEditor?.id ?? "new"} className="space-y-3" onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              void act(async () => {
                const result = await api("/api/v1/autopilot/policies", "POST", {
                  source: String(fields.get("source") ?? "").trim(),
                  sampleRate: Number(fields.get("sampleRate")),
                  retentionDays: Number(fields.get("retentionDays")),
                  dailyCandidateLimit: Number(fields.get("dailyCandidateLimit")),
                  redactPii: fields.has("redactPii"),
                  enabled: fields.has("enabled"),
                });
                setPolicyEditor(undefined);
                return result;
              });
            }}>
              <h2 className="font-semibold">{policyEditor ? `Edit policy for ${policyEditor.source}` : "Set a policy for a traffic source"}</h2>
              <div className="grid gap-3 md:grid-cols-2 [&_input:not([type=checkbox])]:mt-1 [&_input:not([type=checkbox])]:block [&_input:not([type=checkbox])]:w-full [&_input:not([type=checkbox])]:rounded-lg [&_input:not([type=checkbox])]:border [&_input:not([type=checkbox])]:border-solid [&_input:not([type=checkbox])]:border-border [&_input:not([type=checkbox])]:bg-background [&_input:not([type=checkbox])]:p-2">
                <label className="text-sm">Traffic source<input name="source" required maxLength={120} defaultValue={policyEditor?.source} readOnly={Boolean(policyEditor)} /></label>
                <label className="text-sm">Sample rate<input name="sampleRate" type="number" required min="0.01" max="1" step="0.01" defaultValue={policyEditor?.sampleRate ?? 1} /></label>
                <label className="text-sm">Retention days<input name="retentionDays" type="number" required min="1" max="3650" defaultValue={policyEditor?.retentionDays ?? 90} /></label>
                <label className="text-sm">Daily candidate limit<input name="dailyCandidateLimit" type="number" required min="1" max="1000000" defaultValue={policyEditor?.dailyCandidateLimit ?? 500} /></label>
                <label className="flex items-center gap-2 text-sm"><input name="redactPii" type="checkbox" defaultChecked={policyEditor?.redactPii ?? true} /> Redact emails and phone numbers</label>
                <label className="flex items-center gap-2 text-sm"><input name="enabled" type="checkbox" defaultChecked={policyEditor?.enabled ?? true} /> Enable policy</label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary" disabled={busy}>Save policy</Button>
                {policyEditor && <Button disabled={busy} onClick={() => setPolicyEditor(undefined)}>Cancel edit</Button>}
                <Button disabled={busy} onClick={() => {
                  if (window.confirm("Run retention now? Expired events will be permanently deleted.")) {
                    void act(() => api("/api/v1/autopilot/run", "POST", {}));
                  }
                }}>Run retention and queue report</Button>
              </div>
            </form>
          </Card>
          {(data.policies ?? []).map((item) => (
          <Card key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
            <p>{item.source} · sampling {item.sampleRate} · retain {item.retentionDays} days · limit {item.dailyCandidateLimit}/day · PII redaction {item.redactPii ? "on" : "off"}</p>
            <div className="flex gap-2">
            <Button disabled={busy} onClick={() => setPolicyEditor(item)}>Edit policy</Button>
            <Button disabled={busy} className="text-destructive" onClick={() => {
              if (window.confirm(`Permanently delete the policy for “${item.source}”? This removes its sampling, redaction, and retention settings.`)) {
                void act(() => api(`/api/v1/autopilot/policies/${item.id}`, "DELETE", { confirm: item.id }));
              }
            }}>Delete policy</Button>
            </div>
          </Card>
        ))}{data.result != null && <pre className="overflow-auto rounded-xl border border-border bg-card text-card-foreground shadow-sm p-4 text-xs">{JSON.stringify(data.result, null, 2)}</pre>}</section>}
        </>}
    </WorkspacePageShell>
  );
}
