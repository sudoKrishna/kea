"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Bot, Check, CircleDashed, Clock3, Coins, Send, ShieldCheck, UserRound } from "lucide-react";
import { apiUrl } from "../dashboard/sidebar";
import { WorkspacePageShell } from "../dashboard/workspace-page-shell";
import { Badge, Button, Card } from "../ui/primitives";
import { readWorkspaceApiKeys, subscribeToWorkspaceApiKeys } from "../../lib/api-keys";
import { readWorkspaceToken, workspaceFetch } from "../../lib/workspace-session";

type Turn = {
  id: string;
  prompt: string;
  response?: string;
  promptVersion: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
  costUsd?: number | null;
  trafficStatus?: "accepted" | "duplicate" | "not_sampled";
  error?: string;
  busy?: boolean;
};

const inputClass = "min-h-11 rounded-lg border border-solid border-border bg-background px-3 text-sm text-foreground";

export function AppPlayground() {
  const [apiKey, setApiKey] = useState("");
  const [appName, setAppName] = useState("Support assistant playground");
  const [version, setVersion] = useState("support-v1");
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

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [turns]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = prompt.trim();
    if (!message || busy) return;
    const id = crypto.randomUUID();
    const turn: Turn = { id, prompt: message, promptVersion: version, busy: true };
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
        body: JSON.stringify({ prompt: message, appName: appName.trim(), promptVersion: version }),
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? `Kea request failed (${response.status}).`);
      setTurns((current) => current.map((item) => item.id === id ? {
        ...item,
        response: body.assistantResponse,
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

  const hasAccess = Boolean(apiKey || readWorkspaceToken());
  const accepted = turns.filter((turn) => turn.trafficStatus === "accepted").length;

  return (
    <WorkspacePageShell
      title="AI app playground"
      description="Try a live support assistant and watch each conversation enter Kea’s real traffic, review, and evaluation workflow."
      active="/playground"
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(290px,.8fr)]">
        <Card className="flex min-h-[620px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-solid border-border p-4 sm:p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Bot size={20} aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Your demo support app</p>
              <p className="text-xs text-muted-foreground">Uses the model configured for this Kea backend</p>
            </div>
            <Badge tone="success"><span className="size-1.5 rounded-full bg-current" /> Live model</Badge>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5" aria-live="polite">
            {!turns.length && (
              <div className="grid min-h-[390px] place-items-center text-center">
                <div className="max-w-sm">
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-solid border-border bg-muted text-muted-foreground"><MessagesIcon /></span>
                  <h2 className="mt-4 font-semibold">Start with a real question</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">Chat with the demo app. Kea will generate its answer with your configured model and send the interaction into the live review queue.</p>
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
                  </div>
                </div>
              </article>
            ))}
            <div ref={endRef} />
          </div>

          <form onSubmit={send} className="border-t border-solid border-border p-4 sm:p-5">
            <div className="mb-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px]">
              <label className="text-xs font-medium text-muted-foreground">App/source name
                <input value={appName} onChange={(event) => setAppName(event.target.value)} maxLength={120} className={`${inputClass} mt-1.5 w-full`} />
              </label>
              <label className="text-xs font-medium text-muted-foreground">Assistant prompt version
                <select value={version} onChange={(event) => setVersion(event.target.value)} className={`${inputClass} mt-1.5 w-full`}>
                  <option value="support-v1">Concise · v1</option>
                  <option value="support-v2">Step-by-step · v2</option>
                </select>
              </label>
            </div>
            <label htmlFor="playground-prompt" className="sr-only">Message your demo support assistant</label>
            <div className="flex items-end gap-2 rounded-xl border border-solid border-border bg-background p-2 focus-within:border-[color:var(--blue-border)]">
              <textarea id="playground-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000} rows={2} placeholder="Ask the demo assistant something you’d ask your own app…" className="max-h-36 min-h-10 flex-1 resize-y bg-transparent px-2 py-1.5 text-sm leading-6 outline-none placeholder:text-muted-foreground" />
              <Button variant="primary" type="submit" disabled={busy || !hasAccess || !prompt.trim() || !appName.trim()} aria-label="Send message"><Send size={16} aria-hidden /></Button>
            </div>
            {!hasAccess && <p className="mt-2 text-xs text-amber-500">Connect your workspace token from the account menu or <Link href="/settings/api-keys" className="underline">set up a reviewer key</Link> to send messages.</p>}
            {error && !turns.some((turn) => turn.error) && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
          </form>
        </Card>

        <aside className="space-y-4">
          <Card className="p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">What happens in Kea</p>
            <ol className="mt-4 space-y-4">
              <FlowStep number="1" title="The app answers" description="Kea calls the configured model with the selected assistant prompt version." complete={turns.some((turn) => Boolean(turn.response))} />
              <FlowStep number="2" title="Traffic is recorded" description="The prompt, answer, model version, latency, and cost enter the real traffic pipeline." complete={accepted > 0} />
              <FlowStep number="3" title="You verify the answer" description="Approve a conversation and add the correct reference answer to make a golden case." complete={false} href="/datasets" action="Open review queue" />
              <FlowStep number="4" title="Rules and evaluations" description="Kea proposes checks from the approved example; run an evaluation to score future answers." complete={false} href="/control/evaluators" action="Open evaluators" />
            </ol>
            <Link href="/workspace/integrations" className="mt-5 flex items-center gap-2 border-t border-solid border-border pt-4 text-xs text-muted-foreground hover:text-foreground">Connecting your own app? See integration setup <ArrowRight size={14} aria-hidden /></Link>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center gap-2"><ShieldCheck size={16} className="text-emerald-500" aria-hidden /><h2 className="text-sm font-semibold">This is a live demo</h2></div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Messages use your backend’s configured model and are stored as playground traffic in this workspace. They are not sent to an external support system. Try the same question with both prompt versions, then review the resulting examples in Kea.</p>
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

function MessagesIcon() {
  return <Bot size={20} aria-hidden />;
}
