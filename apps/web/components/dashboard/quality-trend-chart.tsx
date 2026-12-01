"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import type { Evaluation } from "../../lib/mock-data";
import { Card, Skeleton } from "../ui/primitives";

const dayFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function QualityTrendChart({
  evaluations,
}: {
  evaluations?: Evaluation[];
}) {
  const reduceMotion = useReducedMotion();
  const points = evaluations
    ?.filter(
      ({ quality, status }) => quality !== null && status === "succeeded",
    )
    .slice(0, 8)
    .reverse()
    .map(({ createdAt, quality }) => ({
      date: dayFormat.format(new Date(createdAt)),
      quality: quality!,
    }));

  return (
    <Card aria-labelledby="quality-heading" className="p-5">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="quality-heading" className="text-base font-semibold">
            Quality trend
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Recent successful evaluations
          </p>
        </div>
        <span className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
          <span className="size-2 rounded-full bg-primary" /> Overall score
        </span>
      </div>
      {!points ? (
        <Skeleton className="h-[202px] w-full" />
      ) : points.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">
          Scores will appear after an evaluation succeeds.
        </p>
      ) : (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          className="h-[202px] min-w-0"
        >
          <div
            role="img"
            aria-label={`Quality out of 5 by date. ${points.map(({ date, quality }) => `${date}: ${quality.toFixed(1)}`).join(", ")}`}
            className="h-full"
          >
            <div aria-hidden="true" className="h-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={points}
                  accessibilityLayer={false}
                  margin={{ top: 14, right: 5, bottom: 0, left: 0 }}
                  barCategoryGap="24%"
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    tickMargin={10}
                    minTickGap={12}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                  />
                  <YAxis
                    domain={[0, 5]}
                    ticks={[0, 1, 2, 3, 4, 5]}
                    width={23}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                  />
                  <Bar
                    dataKey="quality"
                    fill="var(--accent)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={44}
                    isAnimationActive={!reduceMotion}
                    animationDuration={650}
                  >
                    <LabelList
                      dataKey="quality"
                      position="top"
                      offset={6}
                      formatter={(value) =>
                        typeof value === "number" ? value.toFixed(1) : ""
                      }
                      fill="var(--muted-foreground)"
                      fontSize={10}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>
      )}
    </Card>
  );
}
