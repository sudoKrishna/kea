"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  loadMockDashboard,
  type DashboardData,
  type Evaluation,
  type StatMetric,
} from "../../lib/mock-data";
import { Dialog, DialogContent } from "../ui/dialog";
import { EvaluationCharts } from "./evaluation-charts";
import { FailureModesList } from "./failure-modes-list";
import { FlightCharts } from "./flight-charts";
import { Header } from "./header";
import { QualityTrendChart } from "./quality-trend-chart";
import { RecentEvaluationsTable } from "./recent-evaluations-table";
import { apiUrl, Sidebar, type Connection } from "./sidebar";
import { StatCard } from "./stat-card";

const storageKey = "kea.dashboard.mock-evaluations";
function isQueuedRun(value: unknown): value is Evaluation {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Evaluation>;
  return (
    typeof row.id === "string" &&
    row.status === "queued" &&
    typeof row.version === "string" &&
    typeof row.model === "string" &&
    typeof row.createdAt === "string" &&
    Number.isFinite(Date.parse(row.createdAt)) &&
    row.quality === null &&
    row.confidence === null &&
    row.latencyMs === null
  );
}

function readQueuedRuns(): Evaluation[] {
  const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  return Array.isArray(value) ? value.filter(isQueuedRun) : [];
}

function getMetrics({ evaluations, regression }: DashboardData): StatMetric[] {
  const successes = evaluations.filter((run) => run.status === "succeeded");
  const scores = successes.flatMap(({ quality }) =>
    quality === null ? [] : [quality],
  );
  const times = successes.flatMap(({ latencyMs }) =>
    latencyMs === null ? [] : [latencyMs],
  );
  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

  return [
    {
      label: "Evaluations",
      value: String(evaluations.length),
      detail: `${successes.length} completed successfully`,
      icon: "evaluations",
    },
    {
      label: "Average quality",
      value: scores.length ? mean(scores).toFixed(2) : "—",
      detail: "Out of 5.0 across successful runs",
      icon: "quality",
      tone: "accent",
    },
    {
      label: "Avg. latency",
      value: times.length ? `${(mean(times) / 1000).toFixed(2)} s` : "—",
      detail: "Judge response time",
      icon: "latency",
    },
    {
      label: "Latest regression",
      value: regression.status,
      detail: `${regression.drops} score drops · ${regression.version}`,
      icon: "regression",
      tone: regression.status === "Regressed" ? "danger" : undefined,
    },
  ];
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData>();
  const [queued, setQueued] = useState<Evaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState("/workspace");
  const [connection, setConnection] = useState<Connection>("checking");
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();

  const load = useCallback(async (notify = false) => {
    try {
      const mock = await loadMockDashboard();
      setData(mock);
      try {
        setQueued(readQueuedRuns());
      } catch {
        // Keep this session's runs if browser storage is unavailable.
      }
      if (notify) toast.success("Dashboard refreshed");
    } catch {
      toast.error("Could not refresh the dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  const checkConnection = useCallback(async (signal?: AbortSignal) => {
    try {
      const timeout = AbortSignal.timeout(3000);
      const response = await fetch(`${apiUrl}/health`, {
        cache: "no-store",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (!signal?.aborted)
        setConnection(response.ok ? "connected" : "offline");
    } catch {
      if (!signal?.aborted) setConnection("offline");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    function updateLocation() {
      setActive(window.location.hash === "#runs" ? "#runs" : "/workspace");
    }
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      updateLocation();
      void load();
      void checkConnection(controller.signal);
    });
    window.addEventListener("hashchange", updateLocation);
    window.addEventListener("popstate", updateLocation);
    return () => {
      controller.abort();
      window.removeEventListener("hashchange", updateLocation);
      window.removeEventListener("popstate", updateLocation);
    };
  }, [load, checkConnection]);

  const evaluations = data && [...queued, ...data.evaluations];
  const metrics =
    data && evaluations ? getMetrics({ ...data, evaluations }) : undefined;

  return (
    <div className="dashboard-shell min-h-screen bg-background font-[family-name:var(--font-geist-sans)] text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[252px] lg:block">
        <Sidebar
          connection={connection}
          active={active}
          onNavigate={(href) => setActive(href)}
        />
      </aside>
      <Dialog open={menu} onOpenChange={setMenu}>
        <DialogContent
          title="Workspace navigation"
          side
          returnFocus={menuButton}
        >
          <Sidebar
            connection={connection}
            active={active}
            onNavigate={(href) => {
              setActive(href);
              setMenu(false);
            }}
          />
        </DialogContent>
      </Dialog>
      <main id="main-content" className="min-w-0 lg:ml-[252px]" tabIndex={-1}>
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="mx-auto max-w-[1550px] px-4 pb-8 pt-5 sm:px-7 lg:px-8 lg:pt-7"
        >
          <Header
            menuButton={menuButton}
            loading={loading}
            onRefresh={() => {
              setLoading(true);
              void load(true);
              void checkConnection();
            }}
            onMenu={() => setMenu(true)}
          />
          <div aria-busy={loading} className="space-y-5">
            <div className="grid gap-4 min-[460px]:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => (
                <StatCard key={index} metric={metrics?.[index]} />
              ))}
            </div>
            <div className="grid gap-5 md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
              <QualityTrendChart evaluations={evaluations} />
              <FailureModesList modes={data?.failureModes} />
            </div>
            <EvaluationCharts
              modes={data?.failureModes}
              dimensions={data?.qualityDimensions}
            />
            <FlightCharts />
            <RecentEvaluationsTable evaluations={evaluations} />
          </div>
          <footer className="mt-5 text-xs text-muted-foreground">
            Evaluation overview uses sample data.
          </footer>
        </motion.div>
      </main>
    </div>
  );
}
