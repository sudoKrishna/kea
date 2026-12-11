"use client";

import { useState } from "react";
import { reportedCost, type ObservedEvent } from "../../lib/observability";
import { cn } from "../../lib/utils";

const views = ["Info", "I/O", "Trace"] as const;
const timestamp = (value: string) => new Date(value).toLocaleString();
const dollars = (value: number | null) => value === null ? "Unreported" : `$${value.toFixed(4)}`;
const duration = (value: number | null) => value === null ? "Unreported" : `${value} ms`;

function formatPayload(value: unknown) {
  if (typeof value === "string") {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return JSON.stringify(value, null, 2) ?? "Unreported";
}

function Payload({ value }: { value: unknown }) {
  return <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed">{formatPayload(value)}</pre>;
}

function attributeName(key: string) {
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_.-]+/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function EventLogDetails({ event, related }: { event: ObservedEvent; related: ObservedEvent[] }) {
  const [view, setView] = useState<(typeof views)[number]>("Info");
  const { input, output, ...attributes } = event.metadata;
  const traceId = typeof attributes.traceId === "string" ? attributes.traceId : "";
  const timeline = related.filter((item) =>
    item.id === event.id ||
    (traceId ? item.metadata.traceId === traceId : event.conversation && item.conversation === event.conversation && item.user === event.user),
  ).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const fields = [
    ["Tool called", event.tool || "Unreported"],
    ["Status", event.outcome],
    ["Event ID", event.id],
    ["Conversation ID", event.conversation || "Unreported"],
    ["Timestamp", timestamp(event.createdAt)],
    ["Latency", duration(event.latency)],
    ["Cost", dollars(event.cost)],
    ["Source", event.source],
    ["Model version", event.modelVersion || "Unreported"],
    ...(event.error ? [["Error", event.error]] : []),
    ...(event.tags.length ? [["Patterns", event.tags.join(", ")]] : []),
  ];

  return (
    <div className="mt-4 space-y-4">
      <div className="flex gap-2 border-b border-solid border-border" role="group" aria-label="Event detail views">
        {views.map((label) => (
          <button key={label} type="button" aria-pressed={view === label} onClick={() => setView(label)}
            className={cn("rounded-t-md border-0 px-4 py-2 text-sm font-medium", view === label ? "bg-primary text-white" : "bg-transparent text-muted-foreground hover:bg-muted")}>
            {label}
          </button>
        ))}
      </div>
      {view === "Info" && (
        <dl className="text-sm">
          {[...fields, ...Object.entries(attributes).map(([key, value]) => [`Attribute: ${attributeName(key)}`, formatPayload(value)])].map(([label, value]) => (
            <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3 border-b border-solid border-border py-2.5">
              <dt className="break-words text-muted-foreground">{label}</dt>
              <dd className="whitespace-pre-wrap break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {view === "I/O" && (
        <div className="space-y-4">
          <section><h3 className="font-semibold">Input</h3><Payload value={input ?? event.prompt} /></section>
          <section><h3 className="font-semibold">Output</h3><Payload value={output ?? event.response} /></section>
        </div>
      )}
      {view === "Trace" && (
        <div className="space-y-4">
          <div className="rounded-lg bg-muted p-3 text-sm">
            <p className="font-semibold">{traceId ? `Trace · ${traceId}` : event.conversation ? "Conversation trace" : "Recorded event"}</p>
            <p className="mt-1 text-xs text-muted-foreground">{timeline.length} recorded {timeline.length === 1 ? "event" : "events"} · Reported cost {dollars(reportedCost(timeline))}</p>
          </div>
          <ol className="list-none space-y-3">
            {timeline.map((item) => (
              <li key={item.id} className={cn("rounded-lg border border-solid p-3 text-sm", item.id === event.id ? "border-[color:var(--blue-border)]" : "border-border")}>
                <p className="break-words font-medium">{item.tool || item.source}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.outcome} · {duration(item.latency)} · {dollars(item.cost)} · {timestamp(item.createdAt)}</p>
                {item.error && <p className="mt-1 break-words text-xs text-destructive">{item.error}</p>}
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs">Tool input</summary>
                  <Payload value={item.metadata.input ?? item.prompt} />
                </details>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
