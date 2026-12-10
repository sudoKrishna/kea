"use client";

import { Check, RefreshCw, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiUrl } from "../dashboard/sidebar";

type Candidate = {
  id: string;
  status: string;
  createdAt: string;
  event: { source: string; modelVersion: string | null; prompt: string; response: string; tags: string[] };
};

export function DatasetReview() {
  const [key, setKey] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("Enter the reviewer key configured on the API to load pending examples.");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!key) return;
    setBusy(true);
    try {
      const response = await fetch(`${apiUrl}/api/v1/dataset-candidates?status=pending&limit=50`, {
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
  }, [key]);

  useEffect(() => { if (key) void load(); }, [key, load]);

  async function review(candidate: Candidate, decision: "approve" | "reject") {
    setBusy(true);
    try {
      const response = await fetch(`${apiUrl}/api/v1/dataset-candidates/${candidate.id}/review`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-kea-review-key": key },
        body: JSON.stringify({ decision, referenceAnswer: answers[candidate.id], reviewerNote: "Reviewed in Kea dataset queue" }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Review failed");
      setCandidates((current) => current.filter((item) => item.id !== candidate.id));
      setMessage(decision === "approve" ? `Approved and added as ${body.goldenCaseId}` : "Rejected candidate");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f8fa] px-5 py-10 text-[#20232a] md:px-10">
      <div className="mx-auto max-w-5xl">
        <a href="/workspace" className="text-sm text-[#667085]">← Kea workspace</a>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6b7280]">Data quality</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Review traffic examples</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#667085]">Check the real user prompt and model answer. Edit the reference answer, then approve it into the golden dataset or reject it.</p>
          </div>
          <button onClick={() => void load()} disabled={!key || busy} className="inline-flex h-10 items-center gap-2 border border-[#d0d5dd] bg-white px-4 text-sm font-medium disabled:opacity-50">
            <RefreshCw size={15} /> Refresh queue
          </button>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-3 border border-[#e4e7ec] bg-white p-4">
          <ShieldCheck size={18} className="text-[#475467]" />
          <label htmlFor="review-key" className="text-sm font-medium">Reviewer key</label>
          <input id="review-key" type="password" value={key} onChange={(event) => setKey(event.target.value)} placeholder="DATASET_REVIEW_API_KEY" className="h-10 min-w-64 flex-1 border border-[#d0d5dd] px-3 text-sm" />
          <span role="status" className="w-full text-xs text-[#667085]">{message}</span>
        </div>
        <div className="mt-5 space-y-4">
          {candidates.map((candidate) => (
            <article key={candidate.id} className="border border-[#e4e7ec] bg-white p-5 md:p-6">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-[#667085]">
                <span>{candidate.event.source}{candidate.event.modelVersion ? ` · ${candidate.event.modelVersion}` : ""}</span>
                <time>{new Date(candidate.createdAt).toLocaleString()}</time>
              </div>
              <h2 className="mt-5 text-xs font-semibold uppercase tracking-wider text-[#667085]">User prompt</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{candidate.event.prompt}</p>
              <h2 className="mt-5 text-xs font-semibold uppercase tracking-wider text-[#667085]">Model answer from traffic</h2>
              <p className="mt-2 whitespace-pre-wrap border-l-2 border-[#d0d5dd] pl-3 text-sm leading-6 text-[#475467]">{candidate.event.response}</p>
              <label htmlFor={`answer-${candidate.id}`} className="mt-5 block text-xs font-semibold uppercase tracking-wider text-[#667085]">Human-verified reference answer</label>
              <textarea id={`answer-${candidate.id}`} value={answers[candidate.id] ?? ""} onChange={(event) => setAnswers((current) => ({ ...current, [candidate.id]: event.target.value }))} rows={5} className="mt-2 w-full border border-[#d0d5dd] p-3 text-sm leading-6" />
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => void review(candidate, "reject")} disabled={busy} className="inline-flex h-10 items-center gap-2 border border-[#d0d5dd] px-4 text-sm font-medium disabled:opacity-50"><X size={15} /> Reject</button>
                <button onClick={() => void review(candidate, "approve")} disabled={busy || !answers[candidate.id]?.trim()} className="inline-flex h-10 items-center gap-2 bg-[#20232a] px-4 text-sm font-medium text-white disabled:opacity-50"><Check size={15} /> Approve to dataset</button>
              </div>
            </article>
          ))}
          {!busy && key && candidates.length === 0 && <div className="border border-dashed border-[#d0d5dd] bg-white p-10 text-center text-sm text-[#667085]">No pending examples. New ingested traffic will show up here.</div>}
        </div>
      </div>
    </main>
  );
}
