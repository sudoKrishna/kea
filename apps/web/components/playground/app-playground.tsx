"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Bot, Check, CircleDashed, Clock3, Coins, Send, ShieldCheck, UserRound, Wrench } from "lucide-react";
import { apiUrl } from "../dashboard/sidebar";
import { WorkspacePageShell } from "../dashboard/workspace-page-shell";
import { Badge, Button, Card } from "../ui/primitives";
import { readWorkspaceApiKeys, subscribeToWorkspaceApiKeys } from "../../lib/api-keys";
import { readWorkspaceToken, workspaceFetch } from "../../lib/workspace-session";

type Turn = {
  id: string;
  prompt: string;
  orderId: string;
  response?: string;
  intent?: string;
  toolCall?: { name: string; status: "success" | "error"; errorCode?: string };
  toolResult?: unknown;
  promptVersion: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
  costUsd?: number | null;
  trafficStatus?: "accepted" | "duplicate" | "not_sampled";
  error?: string;
  busy?: boolean;
  evaluating?: boolean;
  evaluation?: { id: string; overallScore: number | null; summary: string };
  evaluationError?: string;
};
type DemoOrder = { id: string; label: string; suggestion: string };
type GoldenCase = { id: string; prompt: string; referenceAnswer: string };

const inputClass = "min-h-11 rounded-lg border border-solid border-border bg-background px-3 text-sm text-foreground";

export function AppPlayground() {
  const [apiKey, setApiKey] = useState("");
  const [appName, setAppName] = useState("Kea Shop support");
  const [version, setVersion] = useState("shop-v1");
  const [orders, setOrders] = useState<DemoOrder[]>([]);
  const [goldenCases, setGoldenCases] = useState<GoldenCase[]>([]);
  const [orderId, setOrderId] = useState("KEA-ORD-1042");
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setApiKey(readWorkspaceApiKeys()?.reviewKey ?? "");
    sync();
    return subscribeToWorkspaceApiKeys(sync);
  }, []);

  useEffect(() => {
    if (!apiKey && !readWorkspaceToken()) return;
    const controller = new AbortController();
    const headers = apiKey ? { "x-kea-review-key": apiKey } : undefined;
    Promise.all([
      workspaceFetch(`${apiUrl}/api/v1/playground/orders`, { headers, cache: "no-store", signal: controller.signal }),
      workspaceFetch(`${apiUrl}/api/v1/golden-cases?limit=100`, { headers, cache: "no-store", signal: controller.signal }),
    ]).then(async ([ordersResponse, casesResponse]) => {
      const [ordersBody, casesBody] = await Promise.all([ordersResponse.json(), casesResponse.json()]);
      if (!ordersResponse.ok) throw new Error(ordersBody.error ?? "Could not load demo orders.");
      if (!casesResponse.ok) throw new Error(casesBody.error ?? "Could not load golden cases.");
      if (!controller.signal.aborted) {
        setOrders(ordersBody.items as DemoOrder[]);
        setGoldenCases(casesBody.items as GoldenCase[]);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setError("Could not load the demo store. Check your workspace connection.");
    });
    return () => controller.abort();
  }, [apiKey]);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [turns]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = prompt.trim();
    if (!message || busy) return;
    const id = crypto.randomUUID();
    const turn: Turn = { id, prompt: message, orderId, promptVersion: version, busy: true };
    setTurns((current) => [...current, turn]);
    setPrompt("");
    setError("");
    setBusy(true);

    try {
      const response = await workspaceFetch(`${apiUrl}/api/v1/playground/chat`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(apiKey ? { "x-kea-review-key": apiKey } : {}),
        },
        body: JSON.stringify({ prompt: message, orderId, appName: appName.trim(), promptVersion: version }),
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? `Kea request failed (${response.status}).`);
      setTurns((current) => current.map((item) => item.id === id ? {
        ...item,
        response: body.assistantResponse,
        intent: body.intent,
        toolCall: body.toolCall,
        toolResult: body.toolResult,
        provider: body.provider,
        model: body.model,
        latencyMs: body.latencyMs,
        costUsd: body.costUsd,
        trafficStatus: body.trafficStatus,
        busy: false,
      } : item));
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Could not reach Kea.";
      setError(message);
      setTurns((current) => current.map((item) => item.id === id ? { ...item, error: message, busy: false } : item));
    } finally {
      setBusy(false);
    }
  }

  async function evaluate(turn: Turn) {
    const goldenCase = goldenCases.find((item) => item.prompt === turn.prompt);
    if (!goldenCase || !turn.response || turn.evaluating) return;
    setTurns((current) => current.map((item) => item.id === turn.id ? { ...item, evaluating: true, evaluationError: undefined } : item));
    try {
      const response = await workspaceFetch(`${apiUrl}/api/v1/evaluations`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(apiKey ? { "x-kea-review-key": apiKey } : {}),
        },
        body: JSON.stringify({
          goldenCaseId: goldenCase.id,
          candidateResponse: turn.response,
          modelVersion: turn.promptVersion,
          ...(turn.latencyMs === undefined ? {} : { candidateLatencyMs: turn.latencyMs }),
          ...(turn.costUsd == null ? {} : { candidateCostUsd: turn.costUsd }),
        }),
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? `Evaluation failed (${response.status}).`);
      setTurns((current) => current.map((item) => item.id === turn.id ? {
        ...item,
        evaluating: false,
        evaluation: { id: body.id, overallScore: body.overallScore, summary: body.result?.summary ?? "Evaluation complete." },
      } : item));
    } catch (failure) {
      setTurns((current) => current.map((item) => item.id === turn.id ? {
        ...item,
        evaluating: false,
        evaluationError: failure instanceof Error ? failure.message : "Could not evaluate this response.",
      } : item));
    }
  }

  const hasAccess = Boolean(apiKey || readWorkspaceToken());
  const accepted = turns.filter((turn) => turn.trafficStatus === "accepted").length;
  const completedTurns = turns.filter((turn) => turn.response);
  const averageLatency = completedTurns.length
    ? Math.round(completedTurns.reduce((sum, turn) => sum + (turn.latencyMs ?? 0), 0) / completedTurns.length)
    : null;
  const averageCost = completedTurns.filter((turn) => turn.costUsd !== null && turn.costUsd !== undefined);
  const toolFailures = turns.filter((turn) => turn.toolCall?.status === "error").length;
  const evaluationTurns = turns.filter((turn) => turn.evaluation);
  const averageScore = evaluationTurns.length
    ? (evaluationTurns.reduce((sum, turn) => sum + (turn.evaluation?.overallScore ?? 0), 0) / evaluationTurns.length).toFixed(2)
    : "—";

  return (
    <WorkspacePageShell
      title="Ecommerce support playground"
      description="Try a store support chatbot on order tracking, delivery estimates, refunds, damaged packages, and address changes. See the conversation and tool performance in Kea."
      active="/playground"
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(290px,.8fr)]">
        <Card className="flex min-h-[620px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-solid border-border p-4 sm:p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Bot size={20} aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Kea Shop · customer support</p>
              <p className="text-xs text-muted-foreground">The customer is signed in and has a selected order</p>
            </div>
            <Badge tone="success"><span className="size-1.5 rounded-full bg-current" /> Live model</Badge>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5" aria-live="polite">
            {!turns.length && (
              <div className="grid min-h-[390px] place-items-center text-center">
                <div className="max-w-sm">
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-solid border-border bg-muted text-muted-foreground"><MessagesIcon /></span>
                  <h2 className="mt-4 font-semibold">How can we help with your order?</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">Choose a fictional customer order, ask a question, and watch the assistant check the store’s order tools before it replies.</p>
                </div>
              </div>
            )}
            {turns.map((turn) => (
              <article key={turn.id} className="space-y-3">
                <div className="ml-auto flex max-w-[88%] items-start gap-2.5">
                  <div className="rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-sm leading-6 text-primary-foreground">{turn.prompt}</div>
                  <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full border border-solid border-border text-muted-foreground"><UserRound size={14} aria-hidden /></span>
                </div>
                <div className="flex max-w-[92%] items-start gap-2.5">
                  <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full border border-solid border-border bg-card"><Bot size={14} aria-hidden /></span>
                  <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-solid border-border bg-card px-4 py-3 text-sm leading-6">
                    {turn.busy ? <span className="inline-flex items-center gap-2 text-muted-foreground"><CircleDashed size={15} className="motion-safe:animate-spin" aria-hidden /> Asking the model…</span> : turn.error ? <span className="text-destructive">{turn.error}</span> : turn.response}
                    {turn.response && (
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-solid border-border pt-2 text-[11px] text-muted-foreground">
                        <span>{turn.provider} · {turn.model} · {turn.promptVersion}</span>
                        <span className="inline-flex items-center gap-1"><Clock3 size={12} aria-hidden /> {turn.latencyMs} ms</span>
                        {turn.costUsd !== null && turn.costUsd !== undefined && <span className="inline-flex items-center gap-1"><Coins size={12} aria-hidden /> ${turn.costUsd.toFixed(5)}</span>}
                        <span className="inline-flex items-center gap-1 text-emerald-500"><Check size={12} aria-hidden /> {turn.trafficStatus === "accepted" ? "Sent to Kea" : turn.trafficStatus === "duplicate" ? "Already recorded" : "Filtered by traffic policy"}</span>
                      </div>
                    )}
                    {turn.toolCall && <div className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs">
                      <p className={`flex items-center gap-1.5 font-medium ${turn.toolCall.status === "error" ? "text-amber-500" : "text-foreground"}`}><Wrench size={12} aria-hidden /> {turn.toolCall.name} · {turn.toolCall.status === "error" ? `failed (${turn.toolCall.errorCode})` : "completed"}</p>
                      <details className="mt-1">
                        <summary className="cursor-pointer text-muted-foreground">View store tool result</summary>
                        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-[11px] leading-5 text-muted-foreground">{JSON.stringify(turn.toolResult, null, 2)}</pre>
                      </details>
                    </div>}
                    {turn.response && (turn.evaluation ? (
                      <div className="mt-3 rounded-lg border border-solid border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                        <p className="font-semibold text-emerald-500">Judge score: {turn.evaluation.overallScore?.toFixed(1) ?? "pending"}/5</p>
                        <p className="mt-1 leading-5 text-muted-foreground">{turn.evaluation.summary}</p>
                        <Link href="/control/reviews" className="mt-2 inline-flex items-center gap-1 underline underline-offset-4">Review judge score <ArrowRight size={12} aria-hidden /></Link>
                      </div>
                    ) : goldenCases.some((item) => item.prompt === turn.prompt) ? (
                      <div className="mt-3">
                        <Button variant="primary" disabled={turn.evaluating} onClick={() => void evaluate(turn)}>
                          {turn.evaluating ? "Scoring with Kea…" : "Run judge evaluation"}
                        </Button>
                        {turn.evaluationError && <p role="alert" className="mt-2 text-xs text-destructive">{turn.evaluationError}</p>}
                        <p className="mt-1 text-[11px] text-muted-foreground">Uses the approved golden answer and your configured judge provider; this call may use its API credits.</p>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">To score this answer, first <Link href="/datasets" className="underline underline-offset-4">review it and approve a golden answer</Link>. Then return here and send the same question.</p>
                    ))}
                  </div>
                </div>
              </article>
            ))}
            <div ref={endRef} />
          </div>

          <form onSubmit={send} className="border-t border-solid border-border p-4 sm:p-5">
            <div className="mb-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px]">
              <label className="text-xs font-medium text-muted-foreground">Store/app name
                <input value={appName} onChange={(event) => setAppName(event.target.value)} maxLength={120} className={`${inputClass} mt-1.5 w-full`} />
              </label>
              <label className="text-xs font-medium text-muted-foreground">Assistant prompt
                <select value={version} onChange={(event) => setVersion(event.target.value)} className={`${inputClass} mt-1.5 w-full`}>
                  <option value="shop-v1">Friendly and concise · v1</option>
                  <option value="shop-v2">Clear steps · v2</option>
                </select>
              </label>
            </div>
            <label className="mb-3 block text-xs font-medium text-muted-foreground">Signed-in customer order
              <select value={orderId} onChange={(event) => setOrderId(event.target.value)} disabled={!orders.length} className={`${inputClass} mt-1.5 w-full`}>
                {orders.map((order) => <option key={order.id} value={order.id}>{order.id} · {order.label}</option>)}
              </select>
            </label>
            <div className="mb-3 flex flex-wrap gap-2" aria-label="Example ecommerce support questions">
              {orders.filter((order) => order.id !== "KEA-ORD-7788").map((order) => <Button key={order.id} onClick={() => { setOrderId(order.id); setPrompt(order.suggestion); }} className="min-h-8 px-2.5 text-xs">{order.id === "KEA-ORD-1042" ? "Track order" : order.id === "KEA-ORD-3175" ? "Refund" : order.id === "KEA-ORD-2088" ? "Damaged package" : order.id === "KEA-ORD-4490" ? "Wrong address" : order.id === "KEA-ORD-6619" ? "Wrong delivery location" : "Delayed shipment"}</Button>)}
              {orders.some((order) => order.id === "KEA-ORD-7788") && <Button onClick={() => { setOrderId("KEA-ORD-7788"); setPrompt("Where is my order?"); }} className="min-h-8 px-2.5 text-xs">Trigger lookup failure</Button>}
            </div>
            <label htmlFor="playground-prompt" className="sr-only">Message the ecommerce support assistant</label>
            <div className="flex items-end gap-2 rounded-xl border border-solid border-border bg-background p-2 focus-within:border-[color:var(--blue-border)]">
              <textarea id="playground-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000} rows={2} placeholder="Ask about this order, refund, delivery, or damaged item…" className="max-h-36 min-h-10 flex-1 resize-y bg-transparent px-2 py-1.5 text-sm leading-6 outline-none placeholder:text-muted-foreground" />
              <Button variant="primary" type="submit" disabled={busy || !hasAccess || !orders.length || !prompt.trim() || !appName.trim()} aria-label="Send message"><Send size={16} aria-hidden /></Button>
            </div>
            {!hasAccess && <p className="mt-2 text-xs text-amber-500">Connect your workspace token from the account menu or <Link href="/settings/api-keys" className="underline">set up a reviewer key</Link> to send messages.</p>}
            {hasAccess && !orders.length && !error && <p role="status" className="mt-2 text-xs text-muted-foreground">Loading fictional store orders…</p>}
            <p className="mt-2 text-[11px] text-muted-foreground">Demo orders are fictional. This playground never changes a real address, creates a real claim, or contacts a carrier.</p>
            {error && !turns.some((turn) => turn.error) && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
          </form>
        </Card>

        <aside className="space-y-4">
          <Card className="p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Store support performance</p>
            <dl className="mt-3 grid grid-cols-3 gap-2">
              <Metric label="Assistant calls" value={String(completedTurns.length)} />
              <Metric label="Avg. latency" value={averageLatency === null ? "—" : `${averageLatency} ms`} />
              <Metric label="Tool failures" value={String(toolFailures)} />
              <Metric label="Avg. model cost" value={averageCost.length ? `$${(averageCost.reduce((sum, turn) => sum + (turn.costUsd ?? 0), 0) / averageCost.length).toFixed(5)}` : "—"} />
              <Metric label="Traffic saved" value={String(accepted)} />
              <Metric label="Judge runs" value={String(evaluationTurns.length)} />
              <Metric label="Avg. quality" value={`${averageScore}/5`} />
            </dl>
            <div className="mt-5 border-t border-solid border-border pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">What Kea records</p>
            <ol className="mt-4 space-y-4">
              <FlowStep number="1" title="Order tool call" description="Order lookup, shipment tracking, refund status, address eligibility, or damage handoff." complete={turns.some((turn) => Boolean(turn.toolCall))} />
              <FlowStep number="2" title="Answer and performance" description="Kea captures the model version, tool outcome, latency, and estimated cost." complete={accepted > 0} />
              <FlowStep number="3" title="Human review → golden case" description="Verify the answer and save the correct response for this customer question." complete={false} href="/datasets" action="Review conversations" />
              <FlowStep number="4" title="Evaluate and compare" description="Score responses against approved cases, inspect failures, then compare assistant prompt versions." complete={evaluationTurns.length > 0} href="/control/experiments" action="Compare versions" />
            </ol>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-solid border-border pt-4 text-xs">
              <Link href="/workspace/logs" className="underline underline-offset-4">Traffic logs</Link>
              <Link href="/workspace/errors" className="underline underline-offset-4">Tool errors</Link>
              <Link href="/workspace/patterns" className="underline underline-offset-4">Patterns</Link>
              <Link href="/control/evaluators" className="underline underline-offset-4">Evaluators</Link>
              <Link href="/control/reviews" className="underline underline-offset-4">Judge calibration</Link>
            </div>
            <Link href="/workspace/integrations" className="mt-4 flex items-center gap-2 border-t border-solid border-border pt-4 text-xs text-muted-foreground hover:text-foreground">Connect your production ecommerce app using the SDK <ArrowRight size={14} aria-hidden /></Link>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2"><ShieldCheck size={16} className="text-emerald-500" aria-hidden /><h2 className="text-sm font-semibold">Fictional store, live Kea pipeline</h2></div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">The sample store and orders are fictional, but the assistant uses your configured model and the conversations are saved in this workspace. This lets you inspect actual Kea traffic, review, evaluator, and comparison workflows without connecting a live shop.</p>
            <p className="mt-3 text-xs text-muted-foreground">{turns.length} message{turns.length === 1 ? "" : "s"} · {accepted} new traffic event{accepted === 1 ? "" : "s"} recorded this session</p>
          </Card>
        </aside>
      </div>
    </WorkspacePageShell>
  );
}

function FlowStep({ number, title, description, complete, href, action }: { number: string; title: string; description: string; complete: boolean; href?: string; action?: string }) {
  return (
    <li className="flex gap-3">
      <span className={`grid size-7 shrink-0 place-items-center rounded-full border border-solid text-xs font-medium ${complete ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500" : "border-border text-muted-foreground"}`}>{complete ? <Check size={14} aria-hidden /> : number}</span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
        {href && action && <Link href={href} className="mt-2 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-4">{action}<ArrowRight size={12} aria-hidden /></Link>}
      </div>
    </li>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-lg bg-muted p-2.5">
    <dt className="truncate text-[10px] text-muted-foreground">{label}</dt>
    <dd className="mt-1 truncate text-sm font-semibold">{value}</dd>
  </div>;
}

function MessagesIcon() {
  return <Bot size={20} aria-hidden />;
}
