"use client";

import {
  ArrowLeft,
  Bird,
  Flag,
  LoaderCircle,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { BenchmarkProvider } from "../../../../backend/src/domain/benchmark";
import type {
  world,
  FlightPolicy,
  FlightTrial,
  Gate,
} from "../../../../backend/src/flight/simulator";
import type { FlightAttempt } from "../../../../backend/src/flight/training";
import { ProviderMark } from "../../components/benchmark/provider-mark";
import { apiUrl } from "../../components/dashboard/sidebar";
import { Badge, Button, Card } from "../../components/ui/primitives";
import { providerNames } from "../../lib/benchmark";
import { saveFlightSummary } from "../../lib/flight-summary";
import { birdColors, FlightScene } from "./flight-scene";

type BirdResult = { provider: BenchmarkProvider; model: string } & (
  | {
      status: "available";
      strategy: string;
      policy: FlightPolicy;
      trials: FlightTrial[];
      attempts?: FlightAttempt[][];
    }
  | { status: "unavailable"; reason: string }
);
type Run = {
  world: typeof world;
  seed: number;
  courses: Gate[][];
  birds: BirdResult[];
  practice?: FlightTrial;
  reviews: {
    provider: BenchmarkProvider;
    model: string;
    bird: BenchmarkProvider;
    explanation: string;
  }[];
};
const providers = ["deepseek", "groq", "cerebras", "cohere"] as const;
const causes = {
  gate: "Hit gate",
  floor: "Hit ground",
  ceiling: "Flew too high",
  finished: "Course cleared",
} as const;

export default function FlightLab() {
  const [seed, setSeed] = useState("1432");
  const [round, setRound] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [autoRetry, setAutoRetry] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [replay, setReplay] = useState(0);
  const [speed, setSpeed] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [run, setRun] = useState<Run>();
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);
  const finished = useCallback(() => {
    setPlaying(false);
    setEnded(true);
  }, []);
  const ranked = useMemo(
    () =>
      (run?.birds ?? [])
        .filter((bird) => bird.status === "available")
        .map((bird) => ({
          ...bird,
          startGates: bird.attempts?.reduce(
            (sum, row) => sum + (row[0]?.trial.cleared ?? 0),
            0,
          ),
          gates: bird.trials.reduce((sum, trial) => sum + trial.cleared, 0),
          ticks: bird.trials.reduce((sum, trial) => sum + trial.ticks, 0),
        }))
        .sort((a, b) => b.gates - a.gates || b.ticks - a.ticks),
    [run],
  );
  const practice = run?.practice;
  const racers = useMemo(() => {
    if (practice)
      return [{ name: "Practice bird", color: "#e9d98b", trial: practice }];
    return ranked.flatMap(({ provider, trials, attempts }) => {
      const trial = attempts
        ? attempts[round]?.[attempt]?.trial
        : trials[round];
      return trial
        ? [
            {
              name: providerNames[provider],
              color: birdColors[provider],
              trial,
            },
          ]
        : [];
    });
  }, [practice, ranked, round, attempt]);
  const attemptCount = Math.max(
    1,
    ...ranked.map((bird) => bird.attempts?.[round]?.length ?? 1),
  );
  const retrying = ended && autoRetry && !busy && attempt + 1 < attemptCount;
  useEffect(() => {
    if (!retrying) return;
    const timer = window.setTimeout(() => {
      setAttempt(attempt + 1);
      setEnded(false);
      setReplay((value) => value + 1);
      setPlaying(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [retrying, attempt]);

  const leader = ranked[0];
  const winners = leader
    ? ranked.filter(
        (row) => row.gates === leader.gates && row.ticks === leader.ticks,
      )
    : [];

  function playRound(index: number, attemptIndex = 0) {
    setRound(index);
    setAttempt(attemptIndex);
    setEnded(false);
    setReplay((value) => value + 1);
    setPlaying(Boolean(practice) || ranked.length > 0);
  }

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setBusy(true);
    setPlaying(false);
    try {
      const response = await fetch(`${apiUrl}/api/v1/flight/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seed: Number(seed) }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(62_000),
        ]),
      });
      if (!response.headers.get("content-type")?.includes("application/json"))
        throw new Error("The flight API is unavailable.");
      const data = (await response.json()) as Run | { error: string };
      if (!response.ok || "error" in data)
        throw new Error(
          "error" in data ? data.error : "The flight trial failed.",
        );
      if (controller.signal.aborted) return;
      setRun(data);
      saveFlightSummary(
        data.seed,
        data.birds.flatMap((bird) =>
          bird.status === "available" ? [bird] : [],
        ),
      );
      setRound(0);
      setAttempt(0);
      setEnded(false);
      setReplay((value) => value + 1);
      setPlaying(
        Boolean(data.practice) ||
          data.birds.some((bird) => bird.status === "available"),
      );
    } catch (problem) {
      if (!controller.signal.aborted)
        setError(
          problem instanceof Error
            ? problem.message
            : "The flight trial failed.",
        );
    } finally {
      request.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="dashboard-shell min-h-screen bg-background font-[family-name:var(--font-geist-sans)] text-foreground">
      <header className="border-b border-solid border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-7">
          <Link
            href="/workspace"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft size={16} aria-hidden /> Workspace
          </Link>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            <Bird size={15} aria-hidden /> Sky Trials
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-5 px-4 pb-10 pt-7 sm:px-7">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight">
              Sky Trials
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Four models set starting strategies. The simulator adjusts each
              bird’s path after crashes on three shared courses.
            </p>
          </div>
          <form onSubmit={start} className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-medium">
              Course seed
              <input
                type="number"
                min={1}
                max={2_000_000_000}
                step={1}
                required
                value={seed}
                disabled={busy}
                onChange={(event) => setSeed(event.target.value)}
                className="mt-1 block min-h-10 w-32 rounded-lg border border-solid border-border bg-card px-2 text-sm text-foreground"
              />
            </label>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? (
                <LoaderCircle
                  size={16}
                  aria-hidden
                  className="motion-safe:animate-spin"
                />
              ) : (
                <Flag size={15} aria-hidden />
              )}
              {busy ? "Running trials…" : "Run trials"}
            </Button>
            {busy && (
              <Button onClick={() => request.current?.abort()}>Cancel</Button>
            )}
          </form>
        </header>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-solid border-border bg-card p-3 text-sm text-[var(--danger-text)]"
          >
            {error}
          </p>
        )}
        {busy && (
          <p role="status" className="text-sm text-muted-foreground">
            Collecting strategies, training birds, and reviewing the results.
          </p>
        )}
        {practice && (
          <p
            role="status"
            className="rounded-lg border border-solid border-border bg-card p-3 text-sm"
          >
            No model returned a usable strategy. Playing a practice flight for
            this seed.
          </p>
        )}
        <Card aria-label="Flight replay" className="overflow-hidden">
          {run && !practice && ranked.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-solid border-border px-3 py-2 text-xs">
              <p role="status">
                <strong>
                  Attempt {attempt + 1} of {attemptCount}
                </strong>
                {retrying
                  ? " · Adjusting the flight path and retrying…"
                  : ended
                    ? " · Replay complete"
                    : attempt === 0
                      ? " · Original model strategies"
                      : " · Adjusted after earlier attempts"}
              </p>
              <label className="flex items-center gap-2 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={autoRetry}
                  onChange={(event) => setAutoRetry(event.target.checked)}
                />{" "}
                Auto-retry
              </label>
            </div>
          )}
          <FlightScene
            world={run?.world}
            gates={run?.courses[round]}
            racers={racers}
            replay={replay}
            speed={speed}
            playing={playing}
            onFinish={finished}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-solid border-border p-3">
            {!racers.length && (
              <div className="flex flex-wrap gap-3">
                {providers.map((provider) => (
                  <span
                    key={provider}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
                  >
                    <i
                      aria-hidden
                      className="size-2 rounded-full"
                      style={{ backgroundColor: birdColors[provider] }}
                    />
                    {providerNames[provider]}
                  </span>
                ))}
              </div>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="flight-course">
                Replay course
              </label>
              <select
                id="flight-course"
                value={round}
                disabled={!run || busy || Boolean(practice)}
                onChange={(event) => playRound(Number(event.target.value))}
                className="min-h-9 rounded-lg border border-solid border-border bg-card px-2 text-xs text-foreground"
              >
                {[0, 1, 2].map((index) => (
                  <option key={index} value={index}>
                    Course {index + 1}
                  </option>
                ))}
              </select>
              {attemptCount > 1 && (
                <>
                  <label className="sr-only" htmlFor="flight-attempt">
                    Replay attempt
                  </label>
                  <select
                    id="flight-attempt"
                    value={attempt}
                    disabled={busy}
                    onChange={(event) =>
                      playRound(round, Number(event.target.value))
                    }
                    className="min-h-9 rounded-lg border border-solid border-border bg-card px-2 text-xs text-foreground"
                  >
                    {Array.from({ length: attemptCount }, (_, index) => (
                      <option key={index} value={index}>
                        Attempt {index + 1}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <label className="sr-only" htmlFor="flight-speed">
                Replay speed
              </label>
              <select
                id="flight-speed"
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
                className="min-h-9 rounded-lg border border-solid border-border bg-card px-2 text-xs text-foreground"
              >
                {[1, 2, 4].map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
              <Button
                className="min-h-9 px-2"
                aria-label={playing ? "Pause replay" : "Play replay"}
                disabled={!racers.length || busy}
                onClick={() =>
                  ended
                    ? playRound(round, attempt)
                    : setPlaying((value) => !value)
                }
              >
                {playing ? (
                  <Pause size={15} aria-hidden />
                ) : (
                  <Play size={15} aria-hidden />
                )}
              </Button>
              <Button
                className="min-h-9 px-2"
                aria-label="Restart replay"
                disabled={!racers.length || busy}
                onClick={() => playRound(round, attempt)}
              >
                <RotateCcw size={15} aria-hidden />
              </Button>
            </div>
          </div>
        </Card>
        <Card
          aria-labelledby="flight-results-heading"
          className="overflow-hidden"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
            <div>
              <h2 id="flight-results-heading" className="text-lg font-semibold">
                Flight results
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                A cleared gate earns 1 point. A crash earns 0. Each bird’s best
                attempt per course counts, with survival time breaking ties.
              </p>
            </div>
            {run && <Badge>Seed {run.seed}</Badge>}
          </div>
          {ranked.length > 1 && winners.length > 0 && (
            <p className="mx-4 mb-3 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm sm:mx-5">
              <Trophy size={15} aria-hidden />{" "}
              <strong>{winners.length === 1 ? "Winner" : "Tie"}</strong>{" "}
              {winners.map((bird) => providerNames[bird.provider]).join(", ")}
            </p>
          )}
          {!run && (
            <p className="px-5 pb-5 text-sm text-muted-foreground">
              Run the trials to compare strategies and see separate judge
              reviews.
            </p>
          )}
          {ranked.map((bird, index) => (
            <details
              key={bird.provider}
              className="group border-t border-solid border-border"
            >
              <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm hover:bg-muted sm:px-5">
                <span className="w-4 text-xs text-muted-foreground">
                  {index + 1}
                </span>
                <ProviderMark provider={bird.provider} />
                <span className="min-w-0 flex-1">
                  <strong>{providerNames[bird.provider]}</strong>
                  <span className="ml-2 break-all text-xs text-muted-foreground">
                    {bird.model}
                  </span>
                </span>
                <Badge>
                  <Flag size={12} aria-hidden /> {bird.gates} pts
                </Badge>
                <Badge>
                  <Timer size={12} aria-hidden />{" "}
                  {(bird.ticks / (run?.world.tickRate ?? 60)).toFixed(1)} s
                </Badge>
                <span
                  aria-hidden
                  className="text-muted-foreground transition-transform group-open:rotate-180"
                >
                  ⌄
                </span>
              </summary>
              <div className="benchmark-reveal space-y-4 px-5 pb-5 pt-1 text-sm">
                <p>{bird.strategy}</p>
                {bird.startGates !== undefined && (
                  <p className="text-xs text-muted-foreground">
                    Total gates across the three courses: {bird.startGates} on
                    the first attempts, {bird.gates} with retries.
                  </p>
                )}
                <ul className="flex list-none flex-wrap gap-2">
                  {bird.trials.map((trial, trialIndex) => (
                    <li
                      key={trialIndex}
                      className="rounded-lg bg-muted px-2.5 py-1.5 text-xs tabular-nums"
                    >
                      Course {trialIndex + 1} · {trial.cleared} pts ·{" "}
                      {causes[trial.cause]}
                    </li>
                  ))}
                </ul>
                {bird.attempts?.[round]?.length ? (
                  <div>
                    <h3 className="mb-2 font-semibold">
                      Course {round + 1} learning log
                    </h3>
                    <ol className="list-none divide-y divide-border rounded-lg border border-solid border-border">
                      {bird.attempts[round]!.map(
                        ({ trial, adjustment }, index) => (
                          <li
                            key={index}
                            className="flex flex-wrap items-baseline gap-x-2 px-3 py-2 text-xs"
                          >
                            <strong>Attempt {index + 1}</strong>
                            <span className="text-muted-foreground">
                              {adjustment}
                            </span>
                            <span className="ml-auto tabular-nums">
                              {trial.cleared} pts · {causes[trial.cause]}
                            </span>
                          </li>
                        ),
                      )}
                    </ol>
                  </div>
                ) : null}
                <div>
                  <h3 className="mb-2 font-semibold">Judge reviews</h3>
                  {run?.reviews.some(
                    (review) => review.bird === bird.provider,
                  ) ? (
                    <ul className="list-none space-y-2">
                      {run.reviews
                        .filter((review) => review.bird === bird.provider)
                        .map((review) => (
                          <li
                            key={review.provider}
                            className="flex items-start gap-2 rounded-lg border border-solid border-border p-3 text-xs"
                          >
                            <ProviderMark
                              provider={review.provider}
                              size={15}
                            />
                            <div>
                              <strong>{providerNames[review.provider]}</strong>
                              <p className="mt-1 leading-relaxed text-muted-foreground">
                                {review.explanation}
                              </p>
                            </div>
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No judge reviews returned for this strategy.
                    </p>
                  )}
                </div>
              </div>
            </details>
          ))}
          {run?.birds.map((bird) =>
            bird.status === "unavailable" ? (
              <div
                key={bird.provider}
                className="flex items-center gap-3 border-t border-solid border-border p-4 text-sm"
              >
                <ProviderMark provider={bird.provider} />
                <strong>{providerNames[bird.provider]}</strong>
                <span className="text-xs text-muted-foreground">
                  {bird.reason}
                </span>
              </div>
            ) : null,
          )}
        </Card>
      </main>
    </div>
  );
}
