"use client";

import { workspaceFetch } from "../../lib/workspace-session";
import {
  ArrowLeft,
  ArrowUp,
  BarChart3,
  ChevronDown,
  Layers3,
  LoaderCircle,
  Plus,
  PanelLeft,
  Square,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  getLeaderboard,
  loadHistory,
  providerNames,
  saveTurn,
  skillNames,
  type BenchmarkAnswer,
  type BenchmarkHistoryTurn,
  type BenchmarkProvider,
  type BenchmarkSkill,
  type BenchmarkTurn,
  type StoredTurn,
} from "../../lib/benchmark";
import { cn } from "../../lib/utils";
import { apiUrl } from "../dashboard/sidebar";
import { WorkspaceActions } from "../dashboard/workspace-actions";
import { Dialog, DialogContent } from "../ui/dialog";
import { Badge, Button, Card } from "../ui/primitives";
import { AnswerCard } from "./answer-card";
import { TraceWaterfall } from "./trace-waterfall";

interface ModelInfo {
  provider: BenchmarkProvider;
  model: string;
  configured: boolean;
}

interface ModelRoster {
  models: ModelInfo[];
}

type Answered = Extract<BenchmarkAnswer, { status: "answered" }>;

function pickWinners(
  answers: BenchmarkAnswer[],
  score: (answer: Answered) => number | null,
) {
  const ranked = answers.flatMap((answer) => {
    if (answer.status !== "answered" || answer.judgments.length < 2) return [];
    const value = score(answer);
    return value === null ? [] : [{ answer, score: Number(value.toFixed(2)) }];
  });
  const top = Math.max(...ranked.map((row) => row.score));
  return ranked.filter((row) => row.score === top).map((row) => row.answer);
}

function historyFor(turns: StoredTurn[]): BenchmarkHistoryTurn[] {
  return turns.slice(-6).map((turn) => ({
    prompt: turn.prompt,
    answers: Object.fromEntries(
      turn.answers.flatMap((answer) =>
        answer.status === "answered"
          ? [[answer.provider, answer.text.slice(0, 4_000)]]
          : [],
      ),
    ),
  }));
}

const examples = [
  "A fair coin is flipped five times. What is the probability of exactly two heads?",
  "Write a TypeScript function that merges overlapping intervals. Explain the edge cases.",
  "Write a 120-word opening to a story set in a city with no shadows.",
];

function Turn({ turn }: { turn: StoredTurn }) {
  const winners = pickWinners(turn.answers, (answer) => answer.overall);
  const rankedCount = turn.answers.filter(
    (answer) => answer.status === "answered" && answer.judgments.length >= 2,
  ).length;
  const skillWinners = pickWinners(
    turn.answers,
    (answer) => answer.scores?.skill ?? null,
  );

  return (
    <article
      id={`benchmark-turn-${turn.id}`}
      className="benchmark-reveal scroll-mt-4 space-y-3"
      aria-label="Benchmark result"
    >
      <div className="ml-auto max-w-[90%] rounded-xl border border-solid border-border bg-muted px-4 py-3">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
          {turn.prompt}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge>
          <Layers3 size={13} aria-hidden />
          {skillNames[turn.skill]}
        </Badge>
        {turn.classification === "fallback" && (
          <span className="text-xs text-muted-foreground">
            Rule-based classification
          </span>
        )}
      </div>
      {winners.length > 0 ? (
        <div className="flex items-start gap-2 rounded-xl border border-solid border-border bg-card p-3 text-sm">
          <Trophy
            size={17}
            aria-hidden
            className="mt-0.5 shrink-0 text-muted-foreground"
          />
          <div className="min-w-0 space-y-1 break-words">
            <p>
              <strong>
                {rankedCount === 1
                  ? "Only ranked answer"
                  : winners.length > 1
                    ? "Overall tie"
                    : "Best overall"}
              </strong>{" "}
              · {winners.map((model) => model.model).join(", ")}
            </p>
            <p className="text-xs text-muted-foreground">
              {skillWinners.length > 1
                ? "Task skill tie"
                : `Best at ${skillNames[turn.skill].toLowerCase()}`}{" "}
              · {skillWinners.map((model) => model.model).join(", ")}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          A winner needs at least two independent judge scores.
        </p>
      )}
      {turn.trace && <TraceWaterfall trace={turn.trace} />}
      <Card aria-label="Model answers" className="overflow-hidden">
        {turn.answers.map((answer) => (
          <AnswerCard
            key={answer.provider}
            answer={answer}
            winner={winners.some((model) => model.provider === answer.provider)}
          />
        ))}
      </Card>
    </article>
  );
}

function Leaderboard({ history }: { history: StoredTurn[] }) {
  const [filter, setFilter] = useState<BenchmarkSkill | "all">("all");
  const rows = useMemo(
    () => getLeaderboard(history, filter),
    [history, filter],
  );
  const top = rows[0];
  const second = rows[1];
  const hasRecommendation =
    top &&
    top.count >= 2 &&
    second &&
    second.count >= 2 &&
    top.score.toFixed(2) !== second.score.toFixed(2);
  const turnCount = history.filter(
    (turn) => filter === "all" || turn.skill === filter,
  ).length;

  return (
    <Card aria-labelledby="leaderboard-title" className="p-4">
      <div className="flex items-center gap-2">
        <BarChart3 size={17} aria-hidden className="text-muted-foreground" />
        <h2 id="leaderboard-title" className="text-base font-semibold">
          Skill leaderboard
        </h2>
      </div>
      <div className="mt-4 text-xs font-medium">
        <label htmlFor="benchmark-skill">Skill</label>
        <select
          id="benchmark-skill"
          value={filter}
          onChange={(event) =>
            setFilter(event.target.value as BenchmarkSkill | "all")
          }
          className="mt-1.5 block min-h-9 w-full rounded-lg border border-solid border-border bg-background px-2 text-sm text-foreground"
        >
          <option value="all">All skills</option>
          {Object.entries(skillNames).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {rows.length === 0 ? (
        <p className="py-5 text-sm leading-relaxed text-muted-foreground">
          Models appear here once an answer has scores from two judges.
        </p>
      ) : (
        <>
          <ol className="mt-3 list-none">
            {rows.map((row, index) => (
              <li
                key={`${row.provider}:${row.model}`}
                className="flex items-start gap-2 border-b border-solid border-border py-3 text-xs"
              >
                <span className="mt-0.5 shrink-0 text-muted-foreground">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{row.model}</p>
                  <p className="mt-1 text-muted-foreground">
                    {row.count} scored {row.count === 1 ? "answer" : "answers"}
                  </p>
                </div>
                <strong className="shrink-0 tabular-nums">
                  {row.score.toFixed(2)}
                </strong>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            {hasRecommendation ? (
              <>
                Recommended from your runs{" "}
                <strong className="break-words text-foreground">
                  {top.model}
                </strong>
                .
              </>
            ) : (
              <>Run more head-to-head benchmarks for a recommendation.</>
            )}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Mean {filter === "all" ? "overall" : "task"} score out of 5 ·{" "}
            {turnCount} {turnCount === 1 ? "question" : "questions"}
          </p>
        </>
      )}
    </Card>
  );
}

function ChatHistory({
  threads,
  selected,
  disabled,
  onSelect,
}: {
  threads: StoredTurn[];
  selected: string;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col px-4 pb-4 pt-5">
      <Link
        href="/workspace"
        className="mb-5 inline-flex min-h-10 w-fit items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ArrowLeft size={16} aria-hidden /> Workspace
      </Link>
      <Button
        onClick={() => onSelect("")}
        disabled={disabled}
        className="mb-6 justify-start"
      >
        <Plus size={16} aria-hidden /> New chat
      </Button>
      <nav
        aria-label="Conversation history"
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <h2 className="mb-2 px-2 text-xs font-semibold text-muted-foreground">
          Recent chats
        </h2>
        {threads.length ? (
          <ul className="list-none space-y-1">
            {threads.map((thread) => (
              <li key={thread.conversationId}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-current={
                    thread.conversationId === selected ? "true" : undefined
                  }
                  onClick={() => onSelect(thread.conversationId)}
                  className={cn(
                    "block min-h-9 w-full truncate rounded-lg border border-solid border-transparent px-2.5 text-left text-sm transition-colors hover:border-[color:var(--blue-border)] hover:bg-primary hover:text-white disabled:opacity-60",
                    thread.conversationId === selected &&
                      "border-[color:var(--blue-border)] bg-primary font-medium text-white",
                  )}
                  title={thread.prompt}
                >
                  {thread.prompt}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 text-xs text-muted-foreground">
            No saved chats yet.
          </p>
        )}
      </nav>
    </div>
  );
}

export function BenchmarkChat({ initialPrompt = "" }: { initialPrompt?: string }) {
  const [history, setHistory] = useState<StoredTurn[]>([]);
  const [conversation, setConversation] = useState("");
  const [hydrating, setHydrating] = useState(true);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [draft, setDraft] = useState(initialPrompt);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const activeRequest = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const latest = useRef<HTMLDivElement>(null);
  const historyButton = useRef<HTMLButtonElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const turns = useMemo(
    () => history.filter((turn) => turn.conversationId === conversation),
    [history, conversation],
  );
  const threads = useMemo(() => {
    const firstTurns = new Map<string, StoredTurn>();
    for (const turn of history) {
      const first = firstTurns.get(turn.conversationId) ?? turn;
      firstTurns.delete(turn.conversationId);
      firstTurns.set(turn.conversationId, first);
    }
    return [...firstTurns.values()].reverse();
  }, [history]);

  useEffect(() => {
    const controller = new AbortController();
    void loadHistory()
      .then((previous) => {
        if (controller.signal.aborted) return;
        setHistory(previous);
        setConversation(initialPrompt ? "" : previous.at(-1)?.conversationId ?? "");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          toast.info("Saved benchmarks could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setHydrating(false);
      });
    void workspaceFetch(`${apiUrl}/api/v1/benchmark/models`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) =>
        response.ok ? ((await response.json()) as ModelRoster) : null,
      )
      .then((data) => {
        if (data && !controller.signal.aborted) setModels(data.models);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      activeRequest.current?.abort();
    };
  }, [initialPrompt]);

  function selectConversation(id: string) {
    setConversation(id);
    setError("");
    setDraft("");
    input.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = draft.trim();
    if (!prompt || hydrating || activeRequest.current) return;

    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(prompt);
    setDraft("");
    setError("");
    requestAnimationFrame(() =>
      latest.current?.scrollIntoView({ block: "end" }),
    );
    try {
      const response = await workspaceFetch(`${apiUrl}/api/v1/benchmark/turns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, history: historyFor(turns) }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(90_000),
        ]),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("The benchmark API is unavailable.");
      }
      const body = (await response.json()) as BenchmarkTurn | { error: string };
      if (!response.ok || "error" in body) {
        throw new Error(
          "error" in body ? body.error : "The benchmark request failed.",
        );
      }
      if (controller.signal.aborted) return;
      const turn = { ...body, conversationId: conversation || body.id };
      setConversation(turn.conversationId);
      setHistory((previous) => [...previous, turn]);
      void saveTurn(turn).catch(() =>
        toast.info("This benchmark could not be saved in your browser."),
      );
      requestAnimationFrame(() =>
        document
          .getElementById(`benchmark-turn-${turn.id}`)
          ?.scrollIntoView({ block: "start" }),
      );
    } catch (problem) {
      setDraft(prompt);
      if (!controller.signal.aborted) {
        setError(
          problem instanceof TypeError
            ? "Could not reach the Kea API. Check that the backend is running."
            : problem instanceof Error && problem.name === "TimeoutError"
              ? "The benchmark timed out. You can try again."
              : problem instanceof Error
                ? problem.message
                : "Could not complete the benchmark.",
        );
      }
    } finally {
      activeRequest.current = null;
      setPending("");
      input.current?.focus({ preventScroll: true });
    }
  }

  return (
    <div className="dashboard-shell min-h-screen bg-background font-[family-name:var(--font-geist-sans)] text-foreground">
      <aside
        aria-label="Chat sidebar"
        className="fixed inset-y-0 left-0 hidden w-[245px] border-r border-solid border-border bg-card lg:block"
      >
        <ChatHistory
          threads={threads}
          selected={conversation}
          disabled={Boolean(pending) || hydrating}
          onSelect={selectConversation}
        />
      </aside>
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent title="Chats" side returnFocus={historyButton}>
          <ChatHistory
            threads={threads}
            selected={conversation}
            disabled={Boolean(pending) || hydrating}
            onSelect={(id) => {
              selectConversation(id);
              setHistoryOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
      <main className="lg:ml-[245px]">
        <section
          aria-labelledby="benchmark-title"
          className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-7"
        >
          <header className="flex min-h-16 flex-wrap items-center gap-2 border-b border-solid border-border py-2 lg:min-h-[76px]">
            <Button
              ref={historyButton}
              aria-label="Open conversation history"
              className="size-10 px-0 lg:hidden"
              onClick={() => setHistoryOpen(true)}
            >
              <PanelLeft size={18} aria-hidden />
            </Button>
            <h1
              id="benchmark-title"
              className="text-sm font-semibold sm:text-base"
            >
              Benchmark chat
            </h1>
            <details className="group relative ml-auto">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground hover:bg-muted">
                Insights <ChevronDown size={14} aria-hidden />
              </summary>
              <div className="absolute right-0 z-20 mt-1 grid max-h-[75dvh] w-[min(310px,calc(100vw-2rem))] gap-3 overflow-y-auto rounded-xl border border-solid border-border bg-background p-2 shadow-sm">
                <Leaderboard history={history} />
                <Card aria-labelledby="models-title" className="p-4">
                  <h2 id="models-title" className="text-base font-semibold">
                    Model roster
                  </h2>
                  {models.length ? (
                    <ul className="mt-2 list-none">
                      {models.map((model) => (
                        <li
                          key={model.provider}
                          className="flex items-center justify-between gap-2 border-b border-solid border-border py-2.5 text-xs last:border-b-0"
                        >
                          <div className="min-w-0 break-words">
                            <strong>{model.model}</strong>
                            <p className="mt-0.5 text-muted-foreground">
                              {providerNames[model.provider]}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0",
                              model.configured
                                ? "text-[var(--success-text)]"
                                : "text-muted-foreground",
                            )}
                          >
                            {model.configured ? "Configured" : "Missing key"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Model availability is reported by the Kea API.
                    </p>
                  )}
                </Card>
              </div>
            </details>
            <div className="flex"><WorkspaceActions /></div>
          </header>
          <div className="mt-6 flex-1 space-y-7">
            {hydrating ? (
              <p role="status" className="p-4 text-sm text-muted-foreground">
                Loading saved benchmarks…
              </p>
            ) : turns.length === 0 && !pending ? (
              <section className="mx-auto flex max-w-xl flex-col items-center px-2 pb-8 pt-10 text-center sm:pt-[15vh]">
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  What would you like to benchmark?
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Send one question to compare answers and judge scores.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  {examples.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => {
                        setDraft(example);
                        input.current?.focus();
                      }}
                      className="rounded-full border border-solid border-border bg-card px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              turns.map((turn) => <Turn key={turn.id} turn={turn} />)
            )}
            {pending && (
              <div className="space-y-3">
                <p className="ml-auto max-w-[90%] whitespace-pre-wrap break-words rounded-xl border border-solid border-border bg-muted px-4 py-3 text-sm">
                  {pending}
                </p>
                <p
                  role="status"
                  className="flex items-center gap-2 py-2 text-sm text-muted-foreground"
                >
                  <LoaderCircle
                    size={17}
                    className="motion-safe:animate-spin"
                    aria-hidden
                  />{" "}
                  Collecting answers and judge scores…
                </p>
              </div>
            )}
            <div ref={latest} aria-hidden />
          </div>

          <form
            onSubmit={submit}
            className="sticky bottom-0 z-10 mx-auto mt-4 w-full max-w-3xl bg-background pb-4 pt-2"
          >
            {error && (
              <p
                role="alert"
                className="pb-2 text-sm text-[var(--danger-text)]"
              >
                {error}
              </p>
            )}
            <div className="flex items-end gap-2 rounded-[1.4rem] border border-solid border-border bg-card p-2 shadow-sm transition-colors focus-within:border-muted-foreground">
              <label htmlFor="benchmark-question" className="sr-only">
                Benchmark question
              </label>
              <textarea
                id="benchmark-question"
                ref={input}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                disabled={Boolean(pending)}
                maxLength={4_000}
                rows={1}
                placeholder={
                  turns.length ? "Ask a follow-up…" : "Ask a question…"
                }
                className="min-h-10 max-h-36 min-w-0 flex-1 resize-none rounded-xl bg-card px-3 py-2.5 text-sm leading-5 text-foreground outline-none placeholder:text-muted-foreground [field-sizing:content]"
              />
              {pending ? (
                <Button
                  aria-label="Stop benchmark"
                  className="size-10 shrink-0 rounded-full px-0"
                  onClick={() => activeRequest.current?.abort()}
                >
                  <Square size={14} aria-hidden />
                </Button>
              ) : (
                <Button
                  aria-label="Send benchmark question"
                  title="Send"
                  type="submit"
                  variant="primary"
                  className="size-10 shrink-0 rounded-full px-0"
                  disabled={!draft.trim() || hydrating}
                >
                  <ArrowUp size={19} aria-hidden />
                </Button>
              )}
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
