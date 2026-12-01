import { Activity, Clock3, FlaskConical, TrendingDown } from "lucide-react";
import type { StatMetric } from "../../lib/mock-data";
import { cn } from "../../lib/utils";
import { Card, Skeleton } from "../ui/primitives";

const icons = {
  evaluations: FlaskConical,
  quality: Activity,
  latency: Clock3,
  regression: TrendingDown,
};

export function StatCard({ metric }: { metric?: StatMetric }) {
  const Icon = metric && icons[metric.icon];
  return (
    <Card className="min-h-[128px] p-4 xl:p-5">
      {metric && Icon ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              {metric.label}
            </h2>
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground",
                metric.tone === "accent" && "bg-accent text-accent-foreground",
                metric.tone === "danger" &&
                  "bg-[var(--danger-soft)] text-[var(--danger-text)]",
              )}
            >
              <Icon size={16} aria-hidden />
            </span>
          </div>
          <p
            className={cn(
              "mt-1 text-[1.75rem] font-semibold leading-tight tracking-tight tabular-nums",
              metric.tone === "danger" && "text-[var(--danger-text)]",
            )}
          >
            {metric.value}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{metric.detail}</p>
        </>
      ) : (
        <>
          <Skeleton className="mb-4 h-4 w-28" />
          <Skeleton className="mb-3 h-7 w-20" />
          <Skeleton className="h-3 w-3/4" />
        </>
      )}
    </Card>
  );
}
