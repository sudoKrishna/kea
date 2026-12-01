"use client";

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
import { Card } from "../../components/ui/primitives";
import type { Generation, Trial } from "./simulation";

const tooltipStyle = {
  borderRadius: 10,
  borderColor: "var(--border)",
  fontSize: 12,
};
const axisStyle = { fill: "var(--muted-foreground)", fontSize: 10 };

export function TrainingCharts({
  history,
  baseline,
}: {
  history: Generation[];
  baseline: Trial;
}) {
  const performance = [
    {
      name: "Base",
      score: baseline.metrics.score,
      distance: baseline.metrics.distance,
    },
    ...history.map(({ number, best }) => ({
      name: `G${number}`,
      score: best.metrics.score,
      distance: best.metrics.distance,
    })),
  ];
  const stability = history.map(({ number, failures, trials }) => ({
    name: `G${number}`,
    falls: failures,
    upright: trials - failures,
  }));

  return (
    <>
      {[
        {
          key: "score",
          title: "Simulation score",
          description: "Highest score by generation",
          color: "var(--loc-score)",
        },
        {
          key: "distance",
          title: "Distance covered",
          description: "Best candidate distance in meters",
          color: "var(--loc-distance)",
        },
      ].map(({ key, title, description, color }) => {
        const metric = key === "score" ? "score" : "distance";
        return (
          <Card key={key} className="p-4" aria-label={title}>
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            <div className="mt-3 h-40">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart
                  data={performance}
                  margin={{ top: 8, right: 10, bottom: 0, left: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="name"
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                    width={28}
                    tickCount={5}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [
                      typeof value === "number" ? value.toFixed(2) : value,
                      title,
                    ]}
                  />
                  <Line
                    dataKey={metric}
                    type="monotone"
                    stroke={color}
                    strokeWidth={2}
                    dot={{ r: 3, fill: color }}
                    activeDot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        );
      })}
      <Card className="p-4" aria-label="Trial stability">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Trial stability</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Outcome by generation
            </p>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <i
                className="size-2 rounded-sm bg-[var(--loc-upright)]"
                aria-hidden
              />
              Upright
            </span>
            <span className="inline-flex items-center gap-1">
              <i
                className="size-2 rounded-sm bg-[var(--loc-falls)]"
                aria-hidden
              />
              Falls
            </span>
          </div>
        </div>
        {stability.length ? (
          <div className="mt-3 h-40">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={stability}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="name"
                  tick={axisStyle}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, Math.max(...history.map(({ trials }) => trials))]}
                  tick={axisStyle}
                  axisLine={false}
                  tickLine={false}
                  width={24}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "var(--border)", opacity: 0.3 }}
                />
                <Bar
                  stackId="trials"
                  dataKey="upright"
                  name="Upright"
                  fill="var(--loc-upright)"
                  maxBarSize={36}
                  isAnimationActive={false}
                />
                <Bar
                  stackId="trials"
                  dataKey="falls"
                  name="Falls"
                  fill="var(--loc-falls)"
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="grid h-[172px] place-items-center text-center text-xs text-muted-foreground">
            Trial outcomes appear after the first generation.
          </p>
        )}
      </Card>
    </>
  );
}
