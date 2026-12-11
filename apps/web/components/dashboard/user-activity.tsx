"use client";

import { X } from "lucide-react";
import { useId, useState } from "react";
import type { ObservedEvent } from "../../lib/observability";
import { cn } from "../../lib/utils";
import { Button, Card } from "../ui/primitives";

const tabs = ["Conversation", "Metadata", "Trace"] as const;
type Tab = (typeof tabs)[number];
const time = (value: string) => new Date(value).toLocaleString();
const latency = (value: number | null) => value === null ? "Latency unreported" : `${value} ms`;

export function UserActivity({ user, events, onClose }: { user: string; events: ObservedEvent[]; onClose: () => void }) {
  const id = useId();
  const [tab, setTab] = useState<Tab>("Conversation");
  const [selected, setSelected] = useState("");
  const threads = new Map<string, ObservedEvent[]>();
  for (const event of events) {
    const key = event.conversation ? `conversation:${event.conversation}` : `event:${event.id}`;
    const thread = threads.get(key);
    if (thread) thread.push(event);
    else threads.set(key, [event]);
  }
  const active = threads.has(selected) ? selected : threads.keys().next().value;
  const turns = [...(active ? threads.get(active) ?? [] : [])].reverse();
  const latest = turns.at(-1);
  const tags = [...new Set(turns.flatMap((event) => event.tags))];

  return (
    <Card aria-labelledby={`${id}-user`} className="flex max-h-[min(48rem,85dvh)] min-h-0 flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-solid border-border p-4">
        <div className="min-w-0">
          <h2 id={`${id}-user`} className="break-all font-semibold">{user}</h2>
          {latest && <p className="mt-1 text-xs text-muted-foreground">Last event · {time(latest.createdAt)}</p>}
        </div>
        <Button aria-label="Close user details" onClick={onClose} className="size-9 shrink-0 px-0"><X size={16} aria-hidden /></Button>
      </div>
      <div className="p-3">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Conversation
          <select value={active ?? ""} onChange={(event) => setSelected(event.target.value)} className="w-full rounded-md border border-solid border-border bg-background p-2 text-sm text-foreground">
            {Array.from(threads, ([key, items]) => (
              <option key={key} value={key}>{items[0]?.conversation || `Standalone event · ${items[0]?.id}`} · {items.length} {items.length === 1 ? "event" : "events"}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex gap-1 border-b border-solid border-border px-3" role="group" aria-label="User detail views">
        {tabs.map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={tab === label}
            onClick={() => setTab(label)}
            className={cn("flex-1 rounded-t-md border-0 px-1 py-2 text-sm", tab === label ? "bg-primary text-white" : "bg-transparent text-muted-foreground hover:bg-muted")}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 overflow-y-auto p-4">
        {tab === "Conversation" && (
          <div className="space-y-4">
            {tags.length > 0 && <p className="text-xs text-muted-foreground">Patterns · {tags.join(", ")}</p>}
            {turns.map((event) => (
              <article key={event.id} className="space-y-2">
                <div className="ml-4 rounded-lg border border-solid border-border bg-background p-3">
                  <p className="mb-1 text-xs text-muted-foreground">User · {time(event.createdAt)}</p>
                  <p className="whitespace-pre-wrap break-words text-sm">{event.prompt}</p>
                </div>
                <div className="mr-4 rounded-lg bg-muted p-3">
                  <p className="mb-1 text-xs text-muted-foreground">{event.source} · {latency(event.latency)}</p>
                  <p className="whitespace-pre-wrap break-words text-sm">{event.response}</p>
                </div>
              </article>
            ))}
          </div>
        )}
        {tab === "Metadata" && (
          <div className="space-y-3">
            {turns.map((event) => (
              <details key={event.id} className="rounded-md border border-solid border-border p-3" open={turns.length === 1 || undefined}>
                <summary className="cursor-pointer break-all text-sm">{event.id}</summary>
                <pre className="mt-2 whitespace-pre-wrap break-all text-xs text-muted-foreground">{JSON.stringify({
                  source: event.source,
                  modelVersion: event.modelVersion,
                  timestamp: event.createdAt,
                  tags: event.tags,
                  metadata: event.metadata,
                }, null, 2)}</pre>
              </details>
            ))}
          </div>
        )}
        {tab === "Trace" && (
          <ol className="list-none space-y-3">
            {turns.map((event) => (
              <li key={event.id} className="border-l-2 border-solid pl-3 text-sm [border-left-color:var(--blue-border)]">
                <p className="break-words font-medium">{event.tool || event.source}</p>
                <p className="text-xs text-muted-foreground">{time(event.createdAt)} · {event.outcome} · {latency(event.latency)}</p>
                <p className="break-all text-xs text-muted-foreground">Event · {event.id}</p>
                {typeof event.metadata.traceId === "string" && <p className="break-all text-xs text-muted-foreground">Trace · {event.metadata.traceId}</p>}
                {event.error && <p className="break-words text-xs text-destructive">{event.error}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  );
}
