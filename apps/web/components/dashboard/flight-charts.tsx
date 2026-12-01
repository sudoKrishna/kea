"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { providerNames } from "../../lib/benchmark";
import {
  flightChartColors,
  flightSummarySnapshot,
  parseFlightSummary,
  subscribeToFlightSummary,
} from "../../lib/flight-summary";
import { Badge, Card } from "../ui/primitives";

const axis = { fill: "var(--muted-foreground)", fontSize: 11 };
const tooltip = {
  background: "var(--card)",
  borderColor: "var(--border)",
  borderRadius: 10,
  color: "var(--foreground)",
  fontSize: 12,
};
const serverSnapshot = () => null;

export function FlightCharts() {
  const snapshot = useSyncExternalStore(
    subscribeToFlightSummary,
    flightSummarySnapshot,
    serverSnapshot,
  );
  const summary = useMemo(() => parseFlightSummary(snapshot), [snapshot]);
  const link = (
    <Link
      href="/flight"
      className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
    >
      Open Sky Trials <ArrowUpRight size={14} aria-hidden />
    </Link>
  );
  if (!summary)
    return (
      <Card
        aria-labelledby="flight-charts-title"
        className="flex flex-wrap items-center justify-between gap-3 p-5"
      >
        <div>
          <h2 id="flight-charts-title" className="text-base font-semibold">
            Sky Trials learning
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Run a race to see how each bird improves across retries.
          </p>
        </div>
        {link}
      </Card>
    );

  const count = Math.max(...summary.birds.map((bird) => bird.gates.length));
  const progress = Array.from({ length: count }, (_, index) => ({
    attempt: index + 1,
    ...Object.fromEntries(
      summary.birds.map(({ provider, gates }) => [
        provider,
        gates[index] ?? gates.at(-1),
      ]),
    ),
  }));
  const totals = summary.birds.map(({ provider, gates }) => ({
    name: providerNames[provider],
    initial: gates[0],
    best: gates.at(-1),
  }));

  return (
    <section aria-labelledby="flight-charts-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="flight-charts-title" className="text-base font-semibold">
            Sky Trials learning
          </h2>
          <Badge>Seed {summary.seed}</Badge>
        </div>
        {link}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5" aria-labelledby="flight-learning-curve">
          <h3 id="flight-learning-curve" className="text-sm font-semibold">
            Learning curve
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Best gates cleared so far across all three courses
          </p>
          <div className="mt-4 h-48">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart
                data={progress}
                margin={{ top: 5, right: 12, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="attempt"
                  tick={axis}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={axis}
                  axisLine={false}
                  tickLine={false}
                  width={28}
                />
                <Tooltip
                  contentStyle={tooltip}
                  labelFormatter={(label) => `Attempt ${label}`}
                />
                {summary.birds.map(({ provider }) => (
                  <Line
                    key={provider}
                    dataKey={provider}
                    name={providerNames[provider]}
                    stroke={flightChartColors[provider]}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {summary.birds.map(({ provider }) => (
              <span key={provider} className="inline-flex items-center gap-1.5">
                <i
                  aria-hidden
                  className="size-2 rounded-full"
                  style={{ backgroundColor: flightChartColors[provider] }}
                />
                {providerNames[provider]}
              </span>
            ))}
          </div>
        </Card>
        <Card className="p-5" aria-labelledby="flight-learning-gain">
          <h3 id="flight-learning-gain" className="text-sm font-semibold">
            First attempt vs. best
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Total gates before and after retries
          </p>
          <div className="mt-4 h-48">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={totals}
                margin={{ top: 5, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="name"
                  tick={axis}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  allowDecimals={false}
                  tick={axis}
                  axisLine={false}
                  tickLine={false}
                  width={28}
                />
                <Tooltip
                  contentStyle={tooltip}
                  cursor={{ fill: "var(--muted)" }}
                />
                <Bar
                  dataKey="initial"
                  name="First attempt"
                  fill="var(--graphite-400)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="best"
                  name="Best attempt"
                  fill="var(--accent)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={22}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <i
                aria-hidden
                className="size-2 rounded-sm bg-[var(--graphite-400)]"
              />
              First attempt
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i aria-hidden className="size-2 rounded-sm bg-primary" />
              Best attempt
            </span>
          </div>
        </Card>
      </div>
    </section>
  );
}
