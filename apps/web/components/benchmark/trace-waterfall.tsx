"use client";

import * as Popover from "@radix-ui/react-popover";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ChevronDown, Pause, Play, RotateCcw, Workflow, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { providerNames, type BenchmarkTrace } from "../../lib/benchmark";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/primitives";
import { ProviderMark } from "./provider-mark";

const phases = [
  {
    id: "classification",
    label: "Classify question",
    purpose: "Classify the question by skill",
    format: "Structured JSON",
    hue: "bg-[var(--trace-classify)]",
  },
  {
    id: "answer",
    label: "Generate answers",
    purpose: "Answer the question using this model’s conversation history",
    format: "Text",
    hue: "bg-[var(--trace-answer)]",
  },
  {
    id: "judge",
    label: "Judge answers",
    purpose: "Score the other models’ answers against the rubric",
    format: "Structured JSON",
    hue: "bg-[var(--trace-judge)]",
  },
] as const;

const columns =
  "grid grid-cols-[minmax(5.5rem,8.5rem)_minmax(0,1fr)_3.5rem_1rem] items-center gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_4.5rem_1rem]";
const statuses = {
  completed: "Completed",
  partial: "Partial response",
  failed: "Failed",
};

function time(milliseconds: number) {
  return milliseconds < 1000
    ? `${Math.round(milliseconds)} ms`
    : `${(milliseconds / 1000).toFixed(2)} s`;
}

function SwingBar({
  span,
  clock,
  max,
  hue,
}: {
  span: BenchmarkTrace["spans"][number];
  clock: MotionValue<number>;
  max: number;
  hue: string;
}) {
  const progress = useTransform(clock, (playhead) =>
    Math.max(
      0,
      Math.min(1, (playhead - span.startMs) / Math.max(0.001, span.durationMs)),
    ),
  );
  const playhead = useTransform(clock, (value) => `${(value / max) * 100}%`);
  return (
    <span className="relative h-5 min-w-0" aria-hidden>
      <span className="absolute inset-0 border-x border-solid border-[var(--trace-grid)] [background-image:linear-gradient(to_right,var(--trace-grid)_1px,transparent_1px)] [background-size:25%_100%]" />
      <motion.span
        className={cn(
          "absolute inset-y-1.5 min-w-[2px] origin-left rounded-[3px]",
          span.status === "completed"
            ? hue
            : span.status === "partial"
              ? "bg-warning"
              : "bg-destructive",
        )}
        style={{
          left: `${(span.startMs / max) * 100}%`,
          width: `${(span.durationMs / max) * 100}%`,
          scaleX: progress,
        }}
      />
      <motion.span
        className="pointer-events-none absolute inset-y-0 w-px bg-foreground opacity-40"
        style={{ left: playhead }}
      />
    </span>
  );
}

export function TraceWaterfall({ trace }: { trace: BenchmarkTrace }) {
  const [open, setOpen] = useState(false);
  const [selectedCall, setSelectedCall] = useState<string | null>(null);
  const [replay, setReplay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const playback = useRef<ReturnType<typeof animate> | null>(null);
  const clock = useMotionValue(0);
  const reducedMotion = useReducedMotion();
  const max = Math.max(1, trace.durationMs);
  const errors = trace.spans.filter((span) => span.status === "failed").length;

  const spanCount = trace.spans.length;

  useEffect(() => {
    if (!open || !spanCount) return;
    if (reducedMotion) {
      clock.set(max);
      return;
    }
    const controls = animate(clock, [0, max], {
      duration: Math.min(7, Math.max(2, max / 5_000)),
      ease: "linear",
      onPlay: () => setPlaying(true),
      onComplete: () => setPlaying(false),
    });
    playback.current = controls;
    return () => {
      controls.stop();
      playback.current = null;
    };
  }, [clock, max, open, reducedMotion, replay, spanCount]);

  function togglePlayback() {
    if (playing) {
      playback.current?.pause();
      setPlaying(false);
    } else if (clock.get() >= max || !playback.current) {
      setReplay((value) => value + 1);
    } else {
      playback.current.play();
      setPlaying(true);
    }
  }

  if (!spanCount) return null;

  return (
    <details
      className="benchmark-trace group/trace rounded-2xl border border-solid border-border bg-card shadow-sm"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        if (!event.currentTarget.open) setSelectedCall(null);
      }}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-muted sm:px-4 [&::-webkit-details-marker]:hidden">
        <Workflow size={16} className="text-muted-foreground" aria-hidden />
        Run trace
        <span className="ml-auto text-xs tabular-nums text-muted-foreground">
          {time(trace.durationMs)} · {trace.spans.length} calls
          {errors > 0 && ` · ${errors} failed`}
        </span>
        <ChevronDown
          size={16}
          className="shrink-0 transition-transform group-open/trace:rotate-180 motion-reduce:transition-none"
          aria-hidden
        />
      </summary>
      {open && (
        <div
          role="region"
          aria-label="Model call timeline"
          className="border-t border-solid border-border px-3 pb-3 sm:px-4"
        >
          <div className="benchmark-reveal mb-1 flex flex-wrap items-center justify-between gap-3 border-b border-solid border-border py-3">
            <dl className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {[
                ["Duration", time(trace.durationMs)],
                ["Model calls", spanCount],
                ["Failed", errors],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[10px] font-medium text-muted-foreground">
                    {label}
                  </dt>
                  <dd className="text-sm font-semibold tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {!reducedMotion && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={playing ? "Pause trace" : "Play trace"}
                  onClick={togglePlayback}
                  className="grid size-8 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground"
                >
                  {playing ? (
                    <Pause size={13} aria-hidden />
                  ) : (
                    <Play size={13} aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Replay trace animation"
                  title="Replay"
                  onClick={() => setReplay((value) => value + 1)}
                  className="grid size-8 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground"
                >
                  <RotateCcw size={13} aria-hidden />
                </button>
              </div>
            )}
          </div>
          <div
            className={cn(
              columns,
              "min-h-11 text-[10px] text-muted-foreground sm:text-xs",
            )}
          >
            <span>Call</span>
            <div className="flex justify-between gap-1 tabular-nums">
              <span>0 ms</span>
              <span className="hidden min-[460px]:inline">{time(max / 2)}</span>
              <span>{time(max)}</span>
            </div>
            <span className="text-right">Elapsed</span>
          </div>
          {phases.map((phase) => {
            const spans = trace.spans.filter((span) => span.phase === phase.id);
            if (!spans.length) return null;
            return (
              <div
                key={phase.id}
                className="border-t border-solid border-border pt-2"
              >
                <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold">
                  <span className={cn("size-1.5 rounded-full", phase.hue)} />
                  {phase.label}
                </h3>
                {spans.map((span) => (
                  <Popover.Root
                    key={span.id}
                    open={selectedCall === span.id}
                    onOpenChange={(next) =>
                      setSelectedCall((current) =>
                        next ? span.id : current === span.id ? null : current,
                      )
                    }
                  >
                    <Popover.Trigger
                      className={cn(
                        columns,
                        "w-full min-h-9 rounded-md border-0 bg-transparent px-1 text-left text-xs text-foreground transition-colors hover:bg-muted data-[state=open]:bg-muted",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 font-medium">
                        <ProviderMark provider={span.provider} size={14} />
                        <span className="truncate">
                          {providerNames[span.provider]}
                        </span>
                      </span>
                      <SwingBar
                        span={span}
                        clock={clock}
                        max={max}
                        hue={phase.hue}
                      />
                      <span className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                        {time(span.durationMs)}
                      </span>
                      <ChevronDown
                        size={13}
                        aria-hidden
                        className="text-muted-foreground transition-transform motion-reduce:transition-none"
                      />
                    </Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Content
                        side="bottom"
                        align="end"
                        sideOffset={7}
                        collisionPadding={12}
                        aria-label={`${providerNames[span.provider]} call details`}
                        className="dashboard-dialog benchmark-reveal z-30 w-[min(360px,calc(100vw-24px))] max-h-[var(--radix-popover-content-available-height)] overflow-auto rounded-2xl border border-solid border-border bg-card p-4 text-foreground shadow-lg"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-solid border-border bg-background">
                            <ProviderMark provider={span.provider} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <code className="block break-words text-sm font-semibold">
                              POST /chat/completions
                            </code>
                            <Badge
                              className="mt-1"
                              tone={
                                span.status === "completed"
                                  ? "success"
                                  : span.status === "partial"
                                    ? "warning"
                                    : "danger"
                              }
                            >
                              {statuses[span.status]}
                            </Badge>
                          </div>
                          <Popover.Close
                            aria-label="Close call details"
                            className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground"
                          >
                            <X size={15} aria-hidden />
                          </Popover.Close>
                        </div>
                        <p className="mb-3 mt-3 text-sm text-muted-foreground">
                          {phase.purpose}
                        </p>
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-muted p-3 text-xs">
                          {[
                            ["Model", span.model],
                            ["Output", phase.format],
                            ["Started at", time(span.startMs)],
                            ["Duration", time(span.durationMs)],
                          ].map(([label, value]) => (
                            <div key={label} className="min-w-0">
                              <dt className="text-muted-foreground">{label}</dt>
                              <dd className="mt-1 break-words font-medium tabular-nums">
                                {value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </Popover.Content>
                    </Popover.Portal>
                  </Popover.Root>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </details>
  );
}
