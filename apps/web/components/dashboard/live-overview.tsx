"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readWorkspaceApiKeys, subscribeToWorkspaceApiKeys } from "../../lib/api-keys";
import type { Evaluation } from "../../lib/mock-data";
import { readWorkspaceToken, workspaceFetch } from "../../lib/workspace-session";
import { Button, Card } from "../ui/primitives";
import { QualityTrendChart } from "./quality-trend-chart";
import { RecentEvaluationsTable } from "./recent-evaluations-table";
import { apiUrl } from "./sidebar";

type Run = {
  id: string;
  status: Evaluation["status"];
  model: string;
  modelVersion: string | null;
  overallScore: number | null;
  confidence: number | null;
  latencyMs: number | null;
  createdAt: string;
};

export function LiveOverview() {
  const [runs, setRuns] = useState<Evaluation[]>();
  const [status, setStatus] = useState<"loading" | "access" | "ready" | "error">("loading");
  const [revision, setRevision] = useState(0);
  useEffect(() => subscribeToWorkspaceApiKeys(() => setRevision((value) => value + 1)), []);
  useEffect(() => {
    const reviewKey = readWorkspaceApiKeys()?.reviewKey;
    if (!reviewKey && !readWorkspaceToken()) {
      setRuns(undefined);
      setStatus("access");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    workspaceFetch(`${apiUrl}/api/v1/evaluations?limit=30`, {
      headers: reviewKey ? { "x-kea-review-key": reviewKey } : undefined,
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
    }).then(async (response) => {
      if (!response.ok) throw new Error("Could not load evaluations.");
      const { items }: { items: Run[] } = await response.json();
      if (controller.signal.aborted) return;
      setRuns(items.map((run) => ({
        id: run.id,
        status: run.status,
        version: run.modelVersion ?? "Unspecified",
        model: run.model,
        quality: run.overallScore,
        confidence: run.confidence === null ? null : Math.round(run.confidence * 100),
        latencyMs: run.latencyMs,
        createdAt: run.createdAt,
      })));
      setStatus("ready");
    }).catch(() => {
      if (!controller.signal.aborted) setStatus("error");
    });
    return () => controller.abort();
  }, [revision]);

  return (
    <section id={status === "ready" && runs?.length ? undefined : "runs"} className="mx-auto w-full max-w-[1280px] space-y-4 lg:w-[84%]" aria-labelledby="live-evaluations">
      <div className="flex items-center justify-between gap-3">
        <h2 id="live-evaluations" className="text-xl font-semibold">Your evaluation runs</h2>
        {status !== "access" && <Button disabled={status === "loading"} onClick={() => setRevision((value) => value + 1)}>Refresh</Button>}
      </div>
      {status === "access" && <Card className="p-5 text-sm">Connect your workspace to see your evaluation results here. <Link href="/workspace/integrations" className="underline">View setup steps</Link></Card>}
      {status === "loading" && <p role="status" className="text-sm text-muted-foreground">Loading evaluation runs…</p>}
      {status === "error" && <p role="alert" className="text-sm text-destructive">Evaluation runs could not be loaded. Check your connection and workspace access.</p>}
      {status === "ready" && (runs?.length ? (
        <div className="space-y-4">
          <QualityTrendChart evaluations={runs} />
          <RecentEvaluationsTable evaluations={runs} />
        </div>
      ) : <Card className="p-5 text-sm">No evaluation runs yet. Submit an evaluation through the API, SDK, CLI, or MCP to see it here.</Card>)}
    </section>
  );
}
