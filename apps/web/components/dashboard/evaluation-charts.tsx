"use client";

import { useReducedMotion } from "framer-motion";
import {
  LabelList,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { FailureMode, QualityDimension } from "../../lib/mock-data";
import { Card, Skeleton } from "../ui/primitives";

const tooltipStyle = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius)",
  color: "var(--foreground)",
  fontSize: 12,
};

export function EvaluationCharts({
  modes,
  dimensions,
}: {
  modes?: FailureMode[];
  dimensions?: QualityDimension[];
}) {
  const reduceMotion = useReducedMotion();
  const radial =
    modes &&
    [...modes]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map((mode, index) => ({
        ...mode,
        rank: String(index + 1),
        fill: "var(--accent)",
      }));
  const maxCount = radial?.[0]?.count ?? 0;

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card aria-labelledby="failure-distribution-heading" className="p-5">
        <h2
          id="failure-distribution-heading"
          className="text-base font-semibold"
        >
          Failure mode distribution
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Finding counts ranked from most to least common
        </p>
        {!radial ? (
          <Skeleton className="mt-5 h-60 w-full" />
        ) : maxCount === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No failure modes recorded.
          </p>
        ) : (
          <>
            <div
              className="mx-auto mt-3 h-60 max-w-[330px]"
              role="img"
              aria-label={radial
                .map(({ name, count }) => `${name}: ${count}`)
                .join(", ")}
            >
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <RadialBarChart
                  data={[...radial].reverse()}
                  innerRadius="26%"
                  outerRadius="96%"
                  startAngle={90}
                  endAngle={-270}
                  barSize={15}
                  accessibilityLayer={false}
                >
                  <PolarAngleAxis
                    type="number"
                    domain={[0, maxCount * 1.12]}
                    tick={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={false}
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: "var(--foreground)" }}
                  />
                  <RadialBar
                    dataKey="count"
                    name="Findings"
                    background={{ fill: "var(--muted)" }}
                    cornerRadius={5}
                    isAnimationActive={!reduceMotion}
                  >
                    <LabelList
                      dataKey="rank"
                      position="insideStart"
                      fill="var(--accent-foreground)"
                      fontSize={10}
                    />
                  </RadialBar>
                </RadialBarChart>
              </ResponsiveContainer>
            </div>
            <ol className="mx-auto max-w-72 list-none space-y-1 text-xs text-muted-foreground">
              {radial.map(({ rank, name, count }) => (
                <li key={name} className="grid grid-cols-[1rem_1fr_auto] gap-2">
                  <span aria-hidden>{rank}</span>
                  <span>{name}</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {count}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </Card>
      <Card aria-labelledby="quality-dimensions-heading" className="p-5">
        <h2 id="quality-dimensions-heading" className="text-base font-semibold">
          Quality by dimension
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Average judge scores on a 5-point scale
        </p>
        {!dimensions ? (
          <Skeleton className="mt-5 h-60 w-full" />
        ) : dimensions.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No dimension scores recorded.
          </p>
        ) : (
          <div
            className="mx-auto mt-3 h-[275px] max-w-[400px]"
            role="img"
            aria-label={dimensions
              .map(({ name, score }) => `${name}: ${score} out of 5`)
              .join(", ")}
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <RadarChart
                data={dimensions}
                outerRadius="63%"
                accessibilityLayer={false}
              >
                <PolarGrid stroke="var(--border)" />
                <PolarAngleAxis
                  dataKey="name"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <PolarRadiusAxis
                  domain={[0, 5]}
                  tickCount={6}
                  tick={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={false}
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: "var(--foreground)" }}
                  formatter={(value) => `${value} / 5`}
                />
                <Radar
                  dataKey="score"
                  name="Score"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  fill="var(--accent)"
                  fillOpacity={0.2}
                  dot={{ r: 4, fill: "var(--accent)", fillOpacity: 1 }}
                  isAnimationActive={!reduceMotion}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}
