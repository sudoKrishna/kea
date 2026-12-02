"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TrainingCharts } from "./training-charts";
import { Viewport } from "./viewport";
import { createGeneration, gravity, initialPolicy, simulate, targetSpeed, type Focus, type Generation, type Mode, type Trial } from "./simulation";
import styles from "./lab.module.css";

const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const providers = { groq: "Groq", deepseek: "DeepSeek", cerebras: "Cerebras", cohere: "Cohere" };
type Provider = keyof typeof providers;
type Review = { model: string; generation: number; observation: string; recommendation: string; focus: Focus };
const limit = 16;
export default function LocomotionLab() {
  const [mode, setMode] = useState<Mode>("walk");
  const [obstaclesEnabled, setObstaclesEnabled] = useState(true);
  const [provider, setProvider] = useState<Provider>("groq");
  const [history, setHistory] = useState<Generation[]>([]);
  const [training, setTraining] = useState(false);
  const [replay, setReplay] = useState<Trial | null>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [orbit, setOrbit] = useState(-0.39);
  const [review, setReview] = useState<Review | null>(null);
  const [judging, setJudging] = useState(false);
  const [judgeError, setJudgeError] = useState("");
  const focus = useRef<Focus | undefined>(undefined);
  const pending = useRef<AbortController | null>(null);
  const baseline = useMemo(() => simulate(initialPolicy, mode, obstaclesEnabled), [mode, obstaclesEnabled]);
  const latest = history.at(-1);
  const best = latest?.best ?? baseline;
  const shown = replay ?? baseline;

  useEffect(() => () => pending.current?.abort(), []);

  const requestReview = useCallback(async (generation: Generation) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setJudging(true);
    setJudgeError("");
    try {
      const response = await fetch(`${api}/api/v1/locomotion/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          provider, mode, obstaclesEnabled, generation: generation.number, failures: generation.failures,
          sample: generation.replay.metrics, best: generation.best.metrics, policy: generation.best.policy,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not review this generation.");
      if (controller.signal.aborted) return;
      focus.current = result.focus;
      setReview(result);
    } catch (error) {
      if (!controller.signal.aborted) setJudgeError(error instanceof Error ? error.message : "Could not reach the Kea API.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setJudging(false);
      }
    }
  }, [mode, obstaclesEnabled, provider]);

  function show(trial: Trial) {
    setReplay(trial);
    setReplayKey(key => key + 1);
  }

  useEffect(() => {
    if (!training || history.length >= limit) return;
    const timer = window.setTimeout(() => {
      const number = history.length + 1;
      const prior = history.at(-1);
      const generation = createGeneration(mode, number, prior?.best, focus.current, obstaclesEnabled);
      setHistory(values => [...values, generation]);
      show(generation.replay);
      if ([1, 5, 9, 13].includes(number)) void requestReview(generation);
      if (number === limit) {
        setTraining(false);
        show(generation.best);
      }
    }, history.length ? 2200 : 80);
    return () => window.clearTimeout(timer);
  }, [training, history, mode, obstaclesEnabled, requestReview]);

  function reset(nextMode = mode, nextObstaclesEnabled = obstaclesEnabled) {
    pending.current?.abort();
    pending.current = null;
    focus.current = undefined;
    setTraining(false);
    setHistory([]);
    setMode(nextMode);
    setObstaclesEnabled(nextObstaclesEnabled);
    setReview(null);
    setJudgeError("");
    setJudging(false);
    setReplay(null);
    setReplayKey(key => key + 1);
  }

  return (
    <main className={`${styles.shell} dashboard-shell`}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/"><span aria-hidden="true">K</span> Kea</Link>
        <nav aria-label="Workspace">
          <Link href="/workspace">Evaluations</Link><Link href="/puzzle">Puzzle Lab</Link><Link href="/locomotion" aria-current="page">Locomotion</Link>
        </nav>
      </header>
      <div className={styles.main}>
        <div className={styles.intro}>
          <div><h1>Locomotion Lab</h1><p>Train a humanoid with a smooth gait, balance control, and optional hurdle jumps.</p></div>
          <div className={styles.controls}>
            <div className={styles.toggle} aria-label="Training goal">
              <button aria-pressed={mode === "walk"} onClick={() => { if (mode !== "walk") reset("walk"); }}>Walk</button>
              <button aria-pressed={mode === "run"} onClick={() => { if (mode !== "run") reset("run"); }}>Run</button>
            </div>
            <div className={styles.toggle} aria-label="Hurdle obstacles">
              <button aria-pressed={obstaclesEnabled} onClick={() => { if (!obstaclesEnabled) reset(mode, true); }}>Obstacles on</button>
              <button aria-pressed={!obstaclesEnabled} onClick={() => { if (obstaclesEnabled) reset(mode, false); }}>Off</button>
            </div>
            <button className={styles.secondary} onClick={() => reset()} disabled={!latest && !training}>Reset</button>
            <button className={styles.primary} disabled={history.length >= limit} onClick={() => setTraining(value => !value)}>
              {training ? "Pause training" : history.length >= limit ? "Training complete" : history.length ? "Resume training" : "Start training"}
            </button>
          </div>
        </div>

        <div className={styles.layout}>
          <section className={styles.visual} aria-labelledby="viewport-heading">
            <div className={styles.panelHead}>
              <div><h2 id="viewport-heading">{obstaclesEnabled ? "Hurdle course" : "Open track"}</h2><p>{gravity} m/s² gravity · {targetSpeed(mode).toFixed(2)} m/s target · {obstaclesEnabled ? "3 hurdles" : "no obstacles"}</p></div>
              <div className={styles.toggle} aria-label="Camera view">
                <button aria-pressed={orbit !== 0} onClick={() => setOrbit(-0.39)}>Orbit</button>
                <button aria-pressed={orbit === 0} onClick={() => setOrbit(0)}>Side</button>
              </div>
            </div>
            <div className={styles.viewport}>
              <Viewport playbackId={replayKey} frames={shown.frames} orbit={orbit} onOrbitChange={setOrbit} playing={replay !== null} obstaclesEnabled={obstaclesEnabled} />
              <div className={styles.viewportBadge}>{replay ? shown.metrics.fallen ? "Fall replay" : "Stable trial replay" : "Ready to train"}</div>
              <span className={styles.viewportHint}>Drag to orbit</span>
            </div>
            <div className={styles.trackStats}>
              <span>Replay distance <strong>{shown.metrics.distance.toFixed(2)} m</strong></span>
              <span>Upright <strong>{shown.metrics.duration.toFixed(2)} s</strong></span>
              <span>Peak tilt <strong>{shown.metrics.tilt.toFixed(1)}°</strong></span>
              <span>{obstaclesEnabled ? "Hurdles cleared" : "Course"} <strong>{obstaclesEnabled ? `${shown.metrics.obstaclesCleared} / 3` : "Open track"}</strong></span>
            </div>
          </section>

          <section className={styles.panel} aria-labelledby="judge-heading">
            <div className={styles.panelHead}>
              <div><h2 id="judge-heading">LLM judge</h2><p>Reviews telemetry from sample and best trials.</p></div>
              <select aria-label="Judge provider" value={provider} disabled={training || judging} onChange={event => {
                setProvider(event.target.value as Provider);
                focus.current = undefined;
                setReview(null);
                setJudgeError("");
              }}>
                {(Object.entries(providers) as [Provider, string][]).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select>
            </div>
            <div className={styles.judgeBody} aria-live="polite">
              {judging && <p className={styles.wait}>Reviewing telemetry…</p>}
              {judgeError && <p className={styles.error}>{judgeError} The simulator can continue training.</p>}
              {review ? <>
                <p className={styles.source}>{review.model} · Generation {review.generation}</p>
                <h3>What happened</h3><p>{review.observation}</p>
                <h3>What to try</h3><p>{review.recommendation}</p>
                <span className={styles.focus}>Exploration focus · {review.focus}</span>
              </> : !judging && !judgeError && <p>Start training to ask the judge to compare a sample trial with the best attempt.</p>}
              <button className={styles.secondary} disabled={!latest || judging} onClick={() => { if (latest) void requestReview(latest); }}>Review latest</button>
            </div>
          </section>
        </div>

        <section className={styles.panel} aria-labelledby="results-heading">
          <div className={styles.panelHead}>
            <div><h2 id="results-heading">Training progress</h2><p>Eight candidates per generation. Distance, balance, falls, and cleared hurdles shape the next parent.</p></div>
            <span className={styles.count}>{history.length} / {limit} generations</span>
          </div>
          <div className={styles.metrics}>
            <Metric label="Best distance" value={`${best.metrics.distance.toFixed(2)} m`} />
            <Metric label="Best average speed" value={`${best.metrics.speed.toFixed(2)} m/s`} />
            <Metric label="Best score" value={best.metrics.score.toFixed(2)} />
            <Metric label={obstaclesEnabled ? "Best hurdles" : "Course"} value={obstaclesEnabled ? `${best.metrics.obstaclesCleared} / 3` : "Open track"} />
          </div>
          <div className={styles.charts}><TrainingCharts history={history} baseline={baseline} /></div>
          {latest && <div className={styles.replays}>
            <button className={styles.secondary} onClick={() => show(baseline)}>Replay baseline</button>
            <button className={styles.secondary} onClick={() => show(best)}>Replay best</button>
            <div className={styles.generations} aria-label="Generation replays">
              {history.map(generation => (
                <button className={styles.generation} key={generation.number} onClick={() => show(generation.replay)}>
                  <span>Gen {generation.number}</span><strong>{generation.best.metrics.score.toFixed(2)}</strong>
                </button>
              ))}
            </div>
          </div>}
        </section>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className={styles.metric}><span>{label}</span><strong>{value}</strong></div>;
}
