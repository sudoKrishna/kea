"use client";

import { useCallback, useEffect, useState } from "react";
import { apiUrl } from "../dashboard/sidebar";

type Section = "evaluators" | "reviews" | "experiments" | "autopilot";
type Evaluator = { id: string; name: string; version: number; enabled: boolean; description: string; rules: unknown[] };
type GoldenCase = { id: string; name: string };
type Proposal = { id: string; caseName: string; prompt: string; referenceAnswer: string; name: string; description: string; rules: unknown[] };
type Evaluation = { id: string; status: string; input: { prompt: string; candidateResponse: string }; overallScore: number | null };
type Policy = { id: string; source: string; sampleRate: number; retentionDays: number; dailyCandidateLimit: number; redactPii: boolean };
type ExperimentResult = { id: string; status: string; baselineVersion: string; candidateVersion: string; baselineAverage: number | null; candidateAverage: number | null; baselineAvgLatencyMs: number | null; candidateAvgLatencyMs: number | null; baselineAvgCostUsd: number | null; candidateAvgCostUsd: number | null; comparedCases: number; uncoveredCases: number; regressionCount: number };
type ControlData = { evaluators?: Evaluator[]; proposals?: Proposal[]; cases?: GoldenCase[]; draft?: { name: string; description: string; rules: unknown[] }; calibration?: { reviewedRuns?: number; pairedRuns?: number; meanAbsoluteError?: number | null; withinOnePointAgreement?: number | null; dimensionMae?: Record<string, number | null> }; evaluations?: Evaluation[]; policies?: Policy[]; result?: unknown };

export function ControlPanel({ section: rawSection }: { section: string }) {
  const section = ( ["evaluators", "reviews", "experiments", "autopilot"].includes(rawSection) ? rawSection : "evaluators") as Section;
  const [key, setKey] = useState("");
  const [data, setData] = useState<ControlData>({});
  const [message, setMessage] = useState("Enter the reviewer key to load control-plane data.");
  const [busy, setBusy] = useState(false);
  const [baseline, setBaseline] = useState("");
  const [candidate, setCandidate] = useState("");
  const [costLimit, setCostLimit] = useState("");
  const [latencyLimit, setLatencyLimit] = useState("");
  const [source, setSource] = useState("");
  const [reviewerId, setReviewerId] = useState("");
  const [reviewTarget, setReviewTarget] = useState("");
  const [proposalRules, setProposalRules] = useState<Record<string, string>>({});
  const [dimensions, setDimensions] = useState({ correctness: 3, helpfulness: 3, safety: 3, faithfulness: 3 });

  const api = useCallback(async (path: string, method = "GET", body?: unknown) => {
    const response = await fetch(`${apiUrl}${path}`, { method, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(key ? { "x-kea-review-key": key } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    return result;
  }, [key]);

  const load = useCallback(async () => {
    if (section !== "experiments" && !key) return;
    setBusy(true);
    try {
      if (section === "evaluators") {
        const [evaluators, proposals, cases] = await Promise.all([api("/api/v1/evaluators"), api("/api/v1/evaluator-proposals"), fetch(`${apiUrl}/api/v1/golden-cases`).then((r) => r.json())]);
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
  }, [api, key, section]);

  useEffect(() => { if (section === "experiments" || key) void load(); }, [section, key, load]);

  async function act(task: () => Promise<unknown>) {
    setBusy(true);
    try { const result = await task(); setData((current) => ({ ...current, result })); setMessage("Completed successfully"); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Action failed"); }
    finally { setBusy(false); }
  }

  const titles: Record<Section, string> = { evaluators: "Evaluator studio", reviews: "Judge calibration", experiments: "Version experiments", autopilot: "Traffic autopilot" };
  const experimentResult = data.result && typeof data.result === "object" && "baselineVersion" in data.result ? data.result as ExperimentResult : undefined;
  return (
    <main className="min-h-screen bg-[#f7f8fa] px-5 py-10 text-[#20232a] md:px-10">
      <div className="mx-auto max-w-5xl">
        <a href="/workspace" className="text-sm text-[#667085]">← Kea workspace</a>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[#667085]">Kea control plane</p><h1 className="mt-2 text-3xl font-semibold">{titles[section]}</h1></div>
          <a href="/datasets" className="border border-[#d0d5dd] bg-white px-4 py-2 text-sm">Traffic review queue</a>
        </div>
        <nav className="mt-5 flex flex-wrap gap-2">{Object.keys(titles).map((name) => <a key={name} href={`/control/${name}`} className={`border px-3 py-2 text-sm ${section === name ? "border-[#20232a] bg-[#20232a] text-white" : "border-[#d0d5dd] bg-white"}`}>{titles[name as Section]}</a>)}</nav>
        <div className="mt-5 flex flex-wrap items-center gap-3 border border-[#e4e7ec] bg-white p-4"><label htmlFor="review-key" className="text-sm font-medium">Reviewer key</label><input id="review-key" type="password" value={key} onChange={(event) => setKey(event.target.value)} className="h-10 min-w-64 flex-1 border border-[#d0d5dd] px-3 text-sm" placeholder="DATASET_REVIEW_API_KEY" /><span role="status" className="w-full text-xs text-[#667085]">{message}</span></div>

        {section === "evaluators" && <section className="mt-5 space-y-4">
          {(data.proposals ?? []).map((proposal) => <article key={proposal.id} className="border border-[#e4e7ec] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-[#667085]">New autopilot draft · {proposal.caseName}</p><h2 className="mt-2 font-semibold">{proposal.name}</h2><p className="mt-1 text-sm text-[#667085]">{proposal.description}</p></div><div className="flex gap-2"><button disabled={busy} onClick={() => void act(() => api(`/api/v1/evaluator-proposals/${proposal.id}/review`, "POST", { decision: "reject" }))} className="border border-[#d0d5dd] px-3 py-2 text-sm">Reject</button><button disabled={busy} onClick={() => void act(() => api(`/api/v1/evaluator-proposals/${proposal.id}/review`, "POST", { decision: "approve", rules: JSON.parse(proposalRules[proposal.id] ?? JSON.stringify(proposal.rules)) }))} className="bg-[#20232a] px-3 py-2 text-sm text-white">Approve and enable</button></div></div><p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[#667085]">Prompt</p><p className="mt-1 text-sm">{proposal.prompt}</p><p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#667085]">Verified answer</p><p className="mt-1 text-sm">{proposal.referenceAnswer}</p><label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-[#667085]">Edit deterministic rules (JSON)</label><textarea value={proposalRules[proposal.id] ?? JSON.stringify(proposal.rules, null, 2)} onChange={(event) => setProposalRules((current) => ({ ...current, [proposal.id]: event.target.value }))} rows={5} className="mt-2 w-full border border-[#d0d5dd] p-3 font-mono text-xs" /></article>)}
          <div className="border border-[#e4e7ec] bg-white p-5"><h2 className="font-semibold">Draft a deterministic evaluator from a golden case</h2><p className="mt-1 text-sm text-[#667085]">Kea suggests checks; inspect them before saving.</p><div className="mt-3 flex flex-wrap gap-2"><select id="golden-case" className="h-10 min-w-64 flex-1 border border-[#d0d5dd] px-3 text-sm"><option value="">Choose a golden case</option>{(data.cases ?? []).map((item: JsonRecord) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button disabled={busy} onClick={() => { const id = (document.getElementById("golden-case") as HTMLSelectElement).value; void act(async () => { const draft = await api("/api/v1/evaluators/suggest", "POST", { goldenCaseId: id }); setData((current) => ({ ...current, draft })); return draft; }); }} className="bg-[#20232a] px-4 text-sm text-white disabled:opacity-50">Generate suggestion</button></div>{data.draft && <div className="mt-4 border-t pt-4"><pre className="overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(data.draft, null, 2)}</pre><button onClick={() => void act(() => api("/api/v1/evaluators", "POST", data.draft))} className="mt-3 bg-[#20232a] px-4 py-2 text-sm text-white">Save and enable checks</button></div>}</div>
          {(data.evaluators ?? []).map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 border border-[#e4e7ec] bg-white p-5"><div><h2 className="font-medium">{item.name} <span className="text-xs text-[#667085]">v{item.version}</span></h2><p className="mt-1 text-sm text-[#667085]">{item.description} · {item.rules.length} rules</p><pre className="mt-2 text-xs">{JSON.stringify(item.rules)}</pre></div><button onClick={() => void act(() => api(`/api/v1/evaluators/${item.id}`, "PATCH", { enabled: !item.enabled }))} className="border border-[#d0d5dd] px-3 py-2 text-sm">{item.enabled ? "Disable" : "Enable"}</button></article>)}
        </section>}

        {section === "experiments" && <section className="mt-5 border border-[#e4e7ec] bg-white p-5"><h2 className="font-semibold">Compare versions on the golden dataset</h2><p className="mt-1 text-sm text-[#667085]">Evaluations must already exist for both versions. Send candidateLatencyMs and candidateCostUsd with each evaluation to compare model metrics. Cost and latency caps are optional regression gates.</p><div className="mt-4 grid gap-3 md:grid-cols-2"><input value={baseline} onChange={(e) => setBaseline(e.target.value)} placeholder="Baseline version" className="h-10 border border-[#d0d5dd] px-3 text-sm"/><input value={candidate} onChange={(e) => setCandidate(e.target.value)} placeholder="Candidate version" className="h-10 border border-[#d0d5dd] px-3 text-sm"/><input value={costLimit} onChange={(e) => setCostLimit(e.target.value)} placeholder="Max cost increase % (optional)" className="h-10 border border-[#d0d5dd] px-3 text-sm"/><input value={latencyLimit} onChange={(e) => setLatencyLimit(e.target.value)} placeholder="Max latency increase % (optional)" className="h-10 border border-[#d0d5dd] px-3 text-sm"/></div><button disabled={busy || !baseline || !candidate} onClick={() => void act(() => api("/api/v1/regressions", "POST", { baselineVersion: baseline, candidateVersion: candidate, ...(costLimit ? { maxCostIncreasePercent: Number(costLimit) } : {}), ...(latencyLimit ? { maxLatencyIncreasePercent: Number(latencyLimit) } : {}) }))} className="mt-4 bg-[#20232a] px-4 py-2 text-sm text-white disabled:opacity-50">Run comparison</button>{experimentResult && <div className="mt-5 border-t pt-5"><div className="flex flex-wrap items-center justify-between gap-3"><p className="font-medium">{experimentResult.baselineVersion} → {experimentResult.candidateVersion}</p><span className={`border px-3 py-1 text-xs font-semibold uppercase ${experimentResult.status === "regressed" ? "border-red-200 bg-red-50 text-red-700" : experimentResult.status === "incomplete" ? "border-amber-200 bg-amber-50 text-amber-700" : "border-green-200 bg-green-50 text-green-700"}`}>{experimentResult.status}</span></div><p className="mt-2 text-xs text-[#667085]">{experimentResult.comparedCases} cases compared · {experimentResult.uncoveredCases} not covered · {experimentResult.regressionCount} regressions</p><div className="mt-4 grid gap-3 md:grid-cols-3">{[["Quality score", experimentResult.baselineAverage, experimentResult.candidateAverage], ["Avg. model latency", experimentResult.baselineAvgLatencyMs, experimentResult.candidateAvgLatencyMs], ["Avg. judge cost", experimentResult.baselineAvgCostUsd, experimentResult.candidateAvgCostUsd]].map(([label, before, after]) => <div key={String(label)} className="border border-[#e4e7ec] p-4"><p className="text-xs text-[#667085]">{label}</p><p className="mt-2 text-sm">{before === null ? "—" : Number(before).toFixed(3)} <span className="px-1 text-[#98a2b3]">→</span> {after === null ? "—" : Number(after).toFixed(3)}</p></div>)}</div></div>}</section>}

        {section === "reviews" && <section className="mt-5 space-y-4"><div className="grid gap-3 md:grid-cols-3">{Object.entries(data.calibration ?? {}).filter(([, value]) => typeof value === "number").map(([label, value]) => <div key={label} className="border border-[#e4e7ec] bg-white p-4"><p className="text-xs text-[#667085]">{label}</p><p className="mt-2 text-xl font-semibold">{typeof value === "number" ? value.toFixed(2) : String(value ?? "—")}</p></div>)}</div><div className="border border-[#e4e7ec] bg-white p-5"><label className="block text-sm font-medium">Reviewer name or ID<input value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} className="mt-2 h-10 w-full border border-[#d0d5dd] px-3" placeholder="e.g. krishna"/></label><label className="mt-4 block text-sm font-medium">Evaluation to review<select value={reviewTarget} onChange={(e) => setReviewTarget(e.target.value)} className="mt-2 h-10 w-full border border-[#d0d5dd] px-3"><option value="">Choose completed evaluation</option>{(data.evaluations ?? []).map((item) => <option key={item.id} value={item.id}>{item.input.prompt.slice(0, 100)} · score {item.overallScore?.toFixed(1)}</option>)}</select></label>{data.evaluations?.find((item) => item.id === reviewTarget) && <div className="mt-4 grid gap-4 border-y py-4 md:grid-cols-2"><div><p className="text-xs font-semibold uppercase tracking-wide text-[#667085]">Prompt</p><p className="mt-2 whitespace-pre-wrap text-sm">{data.evaluations.find((item) => item.id === reviewTarget)?.input.prompt}</p></div><div><p className="text-xs font-semibold uppercase tracking-wide text-[#667085]">Model answer</p><p className="mt-2 whitespace-pre-wrap text-sm">{data.evaluations.find((item) => item.id === reviewTarget)?.input.candidateResponse}</p></div></div>}<div className="mt-4 grid gap-3 sm:grid-cols-2">{Object.entries(dimensions).map(([name, score]) => <label key={name} className="text-sm capitalize">{name}: {score}/5<input type="range" min="1" max="5" value={score} onChange={(e) => setDimensions((current) => ({ ...current, [name]: Number(e.target.value) }))} className="mt-2 block w-full"/></label>)}</div><button disabled={busy || !reviewTarget || !reviewerId} onClick={() => void act(() => api(`/api/v1/evaluations/${reviewTarget}/reviews`, "POST", { reviewerId, dimensions }))} className="mt-4 bg-[#20232a] px-4 py-2 text-sm text-white disabled:opacity-50">Submit human score</button></div></section>}

        {section === "autopilot" && <section className="mt-5 space-y-4"><div className="border border-[#e4e7ec] bg-white p-5"><h2 className="font-semibold">Set a policy for a traffic source</h2><p className="mt-1 text-sm text-[#667085]">Policies control sampling, sensitive-data redaction, daily candidate limits, and retention.</p><div className="mt-4 grid gap-3 md:grid-cols-2"><input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Traffic source name" className="h-10 border border-[#d0d5dd] px-3 text-sm"/><input id="sample-rate" type="number" min="0.01" max="1" step="0.01" defaultValue="1" placeholder="Sample rate" className="h-10 border border-[#d0d5dd] px-3 text-sm"/><input id="retention-days" type="number" min="1" max="3650" defaultValue="90" placeholder="Retention days" className="h-10 border border-[#d0d5dd] px-3 text-sm"/><input id="daily-limit" type="number" min="1" defaultValue="500" placeholder="Daily candidate limit" className="h-10 border border-[#d0d5dd] px-3 text-sm"/></div><button disabled={busy || !source} onClick={() => void act(() => api("/api/v1/autopilot/policies", "POST", { source, sampleRate: Number((document.getElementById("sample-rate") as HTMLInputElement).value), retentionDays: Number((document.getElementById("retention-days") as HTMLInputElement).value), dailyCandidateLimit: Number((document.getElementById("daily-limit") as HTMLInputElement).value), redactPii: true, enabled: true }))} className="mt-4 bg-[#20232a] px-4 py-2 text-sm text-white">Save policy</button><button disabled={busy} onClick={() => void act(() => api("/api/v1/autopilot/run", "POST", {}))} className="ml-2 border border-[#d0d5dd] px-4 py-2 text-sm">Run retention and queue report</button></div>{(data.policies ?? []).map((item) => <div key={item.id} className="border border-[#e4e7ec] bg-white p-4 text-sm">{item.source} · sampling {item.sampleRate} · retain {item.retentionDays} days · limit {item.dailyCandidateLimit}/day · PII redaction {item.redactPii ? "on" : "off"}</div>)}{data.result && <pre className="overflow-auto border border-[#e4e7ec] bg-white p-4 text-xs">{JSON.stringify(data.result, null, 2)}</pre>}</section>}
      </div>
    </main>
  );
}
