"use client";

import { readWorkspaceToken, workspaceFetch } from "../../lib/workspace-session";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { sampleTraffic } from "../../lib/sample-workspace";
import { readWorkspaceApiKeys, subscribeToWorkspaceApiKeys } from "../../lib/api-keys";
import {
  groupTraffic, observabilitySections, readTrafficSample, reportedCost,
  type ObservabilitySection, type ObservedEvent, type TrafficSample,
} from "../../lib/observability";
import { Dialog, DialogContent } from "../ui/dialog";
import { EventLogDetails } from "./event-log-details";
import { Button, Card, Table } from "../ui/primitives";
import { apiUrl } from "./sidebar";
import { UserActivity } from "./user-activity";
import { WorkspacePageShell } from "./workspace-page-shell";

const limit = 100;
const field = "min-h-10 rounded-lg border border-solid border-border bg-card px-3 text-sm text-foreground";
const cell = "border-b border-solid border-border px-4 py-3 align-top";
const money = (value: number | null) => value === null ? "—" : `$${value.toFixed(4)}`;
const date = (value: string) => new Date(value).toLocaleString();
const errorSignature = (event: ObservedEvent) => event.error || "Unspecified failure";

function Records({ columns, rows, empty, compact = false }: { columns: string[]; rows: { id: string; cells: ReactNode[]; onOpen?: (button: HTMLButtonElement) => void }[]; empty: string; compact?: boolean }) {
  return (
    <Card className="overflow-x-auto">
      <Table {...(compact && { className: "w-full min-w-[510px] border-collapse text-left text-sm" })}>
        <thead className="bg-muted text-muted-foreground">
          <tr>{columns.map((column) => <th key={column} scope="col" className={cell}>{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(({ id, cells, onOpen }) => (
            <tr
              key={id}
              className={onOpen ? "cursor-pointer hover:bg-muted" : undefined}
              onClick={onOpen ? (click) => {
                const button = click.currentTarget.querySelector("button");
                if (button && !button.contains(click.target as Node)) onOpen(button);
              } : undefined}
            >
              {cells.map((value, index) => <td key={index} className={cell}>{value}</td>)}
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={columns.length} className="p-5 text-muted-foreground">{empty}</td></tr>}
        </tbody>
      </Table>
    </Card>
  );
}

function ActivityChart({ events }: { events: ObservedEvent[] }) {
  const byDay = new Map<string, number>();
  for (const { createdAt } of events) {
    const day = createdAt.slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  const data = Array.from(byDay, ([day, count]) => ({ day, count })).sort((a, b) => a.day.localeCompare(b.day));
  if (!data.length) return null;
  return (
    <Card className="p-4">
      <h2 className="mb-3 text-sm font-semibold">Recorded events by day (UTC)</h2>
      <div className="h-44" role="img" aria-label={data.map(({ day, count }) => `${day}: ${count}`).join(", ")}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="day" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
            <YAxis allowDecimals={false} width={28} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
            <Tooltip cursor={false} contentStyle={{ background: "var(--card)", borderColor: "var(--border)" }} itemStyle={{ color: "var(--foreground)" }} />
            <Bar name="Events" dataKey="count" fill="var(--blue-border)" maxBarSize={48} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function ObservabilityPanel({ section, sample = false, initialEvent }: { section: ObservabilitySection; sample?: boolean; initialEvent?: string }) {
  const { title, description } = observabilitySections[section];
  if (section === "integrations") return <IntegrationSteps />;
  return (
    <WorkspacePageShell sample={sample} title={title} description={description} active={`/workspace/${section}`}>
      <TrafficView section={section} sample={sample} initialEvent={initialEvent} />
    </WorkspacePageShell>
  );
}

function TrafficView({ section, sample, initialEvent }: { section: Exclude<ObservabilitySection, "integrations">; sample: boolean; initialEvent?: string }) {
  const [events, setEvents] = useState<ObservedEvent[]>([]);
  const [request, setRequest] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "sample" | "access" | "error">("loading");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [range, setRange] = useState("all");
  const [outcome, setOutcome] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<ObservedEvent | null>(null);
  const eventButton = useRef<HTMLButtonElement | null>(null);
  const [selectedUser, setSelectedUser] = useState("");
  const detailsRef = useRef<HTMLDivElement>(null);
  const selectedRow = useRef<HTMLButtonElement | null>(null);
  const [threshold, setThreshold] = useState(3);

  useEffect(() => subscribeToWorkspaceApiKeys(() => setRequest((value) => value + 1)), []);
  useEffect(() => {
    const controller = new AbortController();
    const reviewKey = readWorkspaceApiKeys()?.reviewKey;
    setEvents([]);
    setSelectedUser("");
    if (sample) {
      const examples = sampleTraffic().map(readTrafficSample);
      setEvents(examples);
      if (section === "logs") setSelectedEvent(examples.find(({ id }) => id === initialEvent) ?? null);
      setState("sample");
      return;
    }
    if (!reviewKey && !readWorkspaceToken()) {
      setState("access");
      return;
    }
    setState("loading");
    workspaceFetch(`${apiUrl}/api/v1/dataset-candidates?status=all&limit=${limit}`, {
      headers: reviewKey ? { "x-kea-review-key": reviewKey } : undefined,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      cache: "no-store",
    }).then(async (response) => {
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      const { items }: { items: { event: TrafficSample }[] } = await response.json();
      if (controller.signal.aborted) return;
      setEvents(items.map(({ event }) => readTrafficSample(event)));
      setState("ready");
    }).catch(() => {
      if (!controller.signal.aborted) setState("error");
    });
    return () => controller.abort();
  }, [request, sample, section, initialEvent]);

  function openEvent(event: ObservedEvent, button: HTMLButtonElement) {
    eventButton.current = button;
    setSelectedEvent(event);
  }

  const query = search.trim().toLowerCase();
  const cutoff = range === "all" ? 0 : Date.now() - Number(range) * 86_400_000;
  const filtered = events.filter((event) =>
    (!source || event.source === source) &&
    (!outcome || event.outcome === outcome) &&
    Date.parse(event.createdAt) >= cutoff &&
    [event.id, event.source, event.modelVersion, event.user, event.conversation, event.tool, event.error, ...event.tags]
      .some((value) => value?.toLowerCase().includes(query)),
  );
  const failures = filtered.filter((event) => event.outcome === "Failed");
  const errorGroups = groupTraffic(failures, (event) => [errorSignature(event)]);
  const userEvents = selectedUser ? events.filter((event) => event.user === selectedUser) : [];
  const empty = !events.length ? "No recorded traffic yet." : "No records match this view.";

  if (state === "access") return (
    <Card className="p-5 text-sm">
      Connect a workspace to view this page with your own data. <Link href="/workspace/integrations" className="underline">View setup steps</Link>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" aria-label="Search traffic" placeholder="Search traffic…" value={search} onChange={(event) => setSearch(event.target.value)} className={`${field} min-w-48 flex-1`} />
        <select aria-label="Time range" value={range} onChange={(event) => setRange(event.target.value)} className={field}>
          <option value="all">All loaded samples</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option>
        </select>
        <select aria-label="Traffic source" value={source} onChange={(event) => setSource(event.target.value)} className={field}>
          <option value="">All sources</option>
          {Array.from(new Set(events.map((event) => event.source))).sort().map((name) => <option key={name}>{name}</option>)}
        </select>
        {section === "logs" && (
          <select aria-label="Outcome" value={outcome} onChange={(event) => setOutcome(event.target.value)} className={field}>
            <option value="">All outcomes</option><option>Success</option><option>Failed</option><option>Unreported</option>
          </select>
        )}
        <Button onClick={() => setRequest((value) => value + 1)}>Refresh</Button>
      </div>
      {state === "loading" && <p role="status" className="text-sm text-muted-foreground">Loading traffic…</p>}
      {state === "error" && <p role="alert" className="text-sm text-destructive">Traffic could not be loaded. Check your API connection and reviewer access, then refresh.</p>}
      {(state === "ready" || state === "sample") && (
        <>
          <p role="status" className="text-xs text-muted-foreground">{filtered.length} matching {state === "sample" ? "sample events" : `events · up to ${limit} latest retained events`}</p>
          {!events.length && <Link href="/workspace/integrations" className="inline-block text-sm underline">Connect a traffic source</Link>}
          {(section === "logs" || section === "patterns") && <ActivityChart events={section === "patterns" ? filtered.filter((event) => event.tags.length > 0) : filtered} />}
          {section === "users" && (
            <div className={userEvents.length ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(21rem,0.65fr)]" : undefined}>
              <Records compact={userEvents.length > 0} columns={["User ID", "Events", "Patterns", "Reported cost", "Last active"]} rows={groupTraffic(filtered, (event) => [event.user]).map(([user, items]) => ({
                id: user,
                cells: [
                  <button
                    key={user}
                    type="button"
                    aria-expanded={selectedUser === user}
                    className="cursor-pointer break-all rounded border-0 bg-transparent text-left font-medium text-foreground underline decoration-muted-foreground underline-offset-4 hover:decoration-[color:var(--blue-border)]"
                    onClick={(event) => {
                      selectedRow.current = event.currentTarget;
                      setSelectedUser(user);
                      requestAnimationFrame(() => detailsRef.current?.focus());
                    }}
                  >{user}</button>,
                  items.length,
                  [...new Set(items.flatMap((event) => event.tags))].join(", ") || "—",
                  money(reportedCost(items)),
                  date(items[0].createdAt),
                ],
              }))} empty={events.length ? "No matching samples report a userId." : empty} />
              {userEvents.length > 0 && (
                <div ref={detailsRef} tabIndex={-1} className="min-w-0 xl:sticky xl:top-4">
                  <UserActivity key={selectedUser} user={selectedUser} events={userEvents} onClose={() => {
                    setSelectedUser("");
                    selectedRow.current?.focus();
                  }} />
                </div>
              )}
            </div>
          )}
          {section === "patterns" && <Records columns={["Traffic tag", "Matches", "Match rate", "Reported cost", "Last seen"]} rows={groupTraffic(filtered, (event) => event.tags).map(([tag, items]) => ({
            id: tag, cells: [tag, items.length, `${(items.length / filtered.length * 100).toFixed(1)}%`, money(reportedCost(items)), date(items[0].createdAt)],
          }))} empty={empty} />}
          {section === "architecture" && (
            <Card className="space-y-3 p-4">
              <h2 className="text-sm font-semibold">Observed traffic paths</h2>
              {groupTraffic(filtered, (event) => [JSON.stringify([event.source, event.modelVersion, event.tool])]).map(([path, items]) => (
                <div key={path} className="grid gap-2 rounded-lg border border-solid border-border p-3 text-sm sm:grid-cols-3">
                  <div><span className="block text-xs text-muted-foreground">Source</span>{items[0].source}</div>
                  <div><span className="block text-xs text-muted-foreground">Model version</span>{items[0].modelVersion || "Unreported"}</div>
                  <div><span className="block text-xs text-muted-foreground">Tool</span>{items[0].tool || "Unreported"} · {items.length} events</div>
                </div>
              ))}
              {!filtered.length && <p className="text-sm text-muted-foreground">{empty}</p>}
            </Card>
          )}
          {section === "tools" && <ActivityChart events={filtered.filter((event) => event.tool)} />}
          {section === "errors" && (
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["Reported failures", failures.length],
                ["Distinct error signatures", errorGroups.length],
                ["Reported cost of failures", money(reportedCost(failures))],
              ].map(([label, value]) => (
                <Card key={label} className="p-4">
                  <h2 className="text-sm text-muted-foreground">{label}</h2>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
                </Card>
              ))}
            </div>
          )}
          {section === "tools" && <Records columns={["Tool", "Calls", "Reported cost", "Success rate", "P90 latency"]} rows={groupTraffic(filtered, (event) => [event.tool]).map(([tool, items]) => {
            const reported = items.filter((item) => item.outcome !== "Unreported");
            const latency = items.flatMap((item) => item.latency === null ? [] : [item.latency]).sort((a, b) => a - b);
            return { id: tool, cells: [tool, items.length, money(reportedCost(items)), reported.length ? `${(reported.filter((item) => item.outcome === "Success").length / reported.length * 100).toFixed(1)}%` : "—", latency.length ? `${latency[Math.ceil(latency.length * 0.9) - 1]} ms` : "—"] };
          })} empty={events.length ? "No matching samples report a toolName." : empty} />}
          {(section === "errors" || section === "alerts") && (
            <>
              {section === "alerts" && (
                <label className="flex flex-wrap items-center gap-2 text-sm">
                  Failures per signature to flag
                  <input type="number" min={1} max={limit} value={threshold} onChange={(event) => setThreshold(Math.max(1, Math.min(limit, Number(event.target.value))))} className={`${field} w-20`} />
                  <span className="text-muted-foreground">Evaluated here when traffic loads or filters change.</span>
                </label>
              )}
              <Records columns={["Error signature", "Occurrences", "Sources", "Last seen"]} rows={errorGroups.filter(([, items]) => section !== "alerts" || items.length >= threshold).map(([error, items]) => ({
                id: error, cells: [error, items.length, [...new Set(items.map((event) => event.source))].join(", "), date(items[0].createdAt)],
              }))} empty={section === "alerts" ? "No alert thresholds reached in this sample." : "No reported failures match this view."} />
            </>
          )}
          {section === "logs" && (
            <>
              <Records columns={["Source / Tool", "Event", "Outcome", "Latency", "Cost", "Timestamp"]} rows={filtered.map((event) => ({
                id: event.id,
                onOpen: (button) => openEvent(event, button),
                cells: [
                  event.tool || event.source,
                  <button
                    key={event.id}
                    type="button"
                    aria-haspopup="dialog"
                    className="cursor-pointer break-all border-0 bg-transparent text-left text-foreground underline decoration-muted-foreground underline-offset-4 hover:decoration-[color:var(--blue-border)]"
                    onClick={(click) => openEvent(event, click.currentTarget)}
                  >{event.id}</button>,
                  event.outcome,
                  event.latency === null ? "—" : `${event.latency} ms`,
                  money(event.cost),
                  date(event.createdAt),
                ],
              }))} empty={empty} />
              <Dialog open={selectedEvent !== null} onOpenChange={(open) => { if (!open) setSelectedEvent(null); }}>
                <DialogContent right title="Event log details" description={selectedEvent ? date(selectedEvent.createdAt) : undefined} returnFocus={eventButton}>
                  {selectedEvent && <EventLogDetails key={selectedEvent.id} event={selectedEvent} related={events} />}
                </DialogContent>
              </Dialog>
            </>
          )}
        </>
      )}
    </div>
  );
}

const steps = [
  { title: "Connect traffic and build golden datasets", description: "Set up keys, connect a source, then verify reference answers in the dataset review queue.", href: "/datasets" },
  { title: "Configure evaluators", description: "Draft deterministic checks from an approved case and enable the rules after review.", href: "/control/evaluators" },
  { title: "Calibrate judges", description: "Compare human scores against completed judge evaluations.", href: "/control/reviews" },
  { title: "Run experiments", description: "Compare versions using submitted quality, cost, and latency results.", href: "/control/experiments" },
  { title: "Connect MCP, CLI, SDK, or CI", description: "Use the platform guide to run evaluations and gate deployments.", href: "https://github.com/sudoKrishna/kea/blob/main/docs/platform-architecture.md#clients" },
  { title: "Set up Autopilot", description: "Set sampling and retention policies. Review and approve new evaluator proposals.", href: "/control/autopilot" },
];

function IntegrationSteps() {
  return (
    <WorkspacePageShell {...observabilitySections.integrations} active="/workspace/integrations">
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center justify-between gap-4 border-[color:var(--blue-border)] p-5">
          <div>
            <h2 className="font-semibold">Try Kea with a live AI app</h2>
            <p className="mt-1 text-sm text-muted-foreground">Chat with a demo support assistant. Its model responses flow into this workspace’s real traffic and review pipeline.</p>
          </div>
          <Link href="/playground" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">Open AI app playground <ArrowRight size={15} aria-hidden /></Link>
        </Card>
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Send your first sample</h2>
          <p className="text-sm text-muted-foreground">Send traffic from your application server. For a public workspace, use an ingestion-role access token with <code>Authorization: Bearer &lt;token&gt;</code>. For a local workspace, use the ingestion key from <Link href="/settings/api-keys" className="underline">API keys</Link> as shown below.</p>
          <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-xs">{`POST /api/v1/traffic/events
x-kea-ingest-key: <server-side ingestion key>
Content-Type: application/json

{"events":[{"source":"support","prompt":"How do I reset my password?",
"response":"Use the reset link on the sign-in page.","tags":["account"],
"metadata":{"userId":"user_42","conversationId":"thread_3",
"toolName":"lookup_help","status":"success","latencyMs":120,"costUsd":0.001}}]}`}</pre>
          <p className="text-sm text-muted-foreground">Metadata is optional. Use opaque user IDs. Report failures with <code>status: "failed"</code> and an <code>errorCode</code>. Use a shared <code>traceId</code> to group related events, and supply <code>input</code> and <code>output</code> for structured payloads.</p>
        </Card>
        <ol className="grid gap-3 sm:grid-cols-2">
          {steps.map(({ title, description, href }) => (
            <li key={href}>
              <Link href={href} className="block h-full rounded-xl border border-solid border-border bg-card p-4 hover:border-[color:var(--blue-border)]">
                <h2 className="text-sm font-semibold">{title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{description}</p>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </WorkspacePageShell>
  );
}
