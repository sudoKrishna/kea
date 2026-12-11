"use client";

import { workspaceFetch } from "../../lib/workspace-session";
import { motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  loadMockDashboard,
  type DashboardData,
  type StatMetric,
} from "../../lib/mock-data";
import { Dialog, DialogContent } from "../ui/dialog";
import { EvaluationCharts } from "./evaluation-charts";
import { FailureModesList } from "./failure-modes-list";
import { FlightCharts } from "./flight-charts";
import { AnalyticsHeader, Header } from "./header";
import { QualityTrendChart } from "./quality-trend-chart";
import { RecentEvaluationsTable } from "./recent-evaluations-table";
import { apiUrl, Sidebar, type Connection } from "./sidebar";
import { StatCard } from "./stat-card";
import { LiveOverview } from "./live-overview";
import { SampleTour } from "./sample-tour";
import { WorkspaceLauncher } from "./workspace-launcher";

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

export function Dashboard({ sample = false }: { sample?: boolean }) {
  const [data, setData] = useState<DashboardData>();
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
      const response = await workspaceFetch(`${apiUrl}/health`, {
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
      if (sample) void load();
      void checkConnection(controller.signal);
    });
    window.addEventListener("hashchange", updateLocation);
    window.addEventListener("popstate", updateLocation);
    return () => {
      controller.abort();
      window.removeEventListener("hashchange", updateLocation);
      window.removeEventListener("popstate", updateLocation);
    };
  }, [load, checkConnection, sample]);

  const evaluations = data?.evaluations;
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
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[232px] lg:block">
        <Sidebar
          sample={sample}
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
            sample={sample}
            connection={connection}
            active={active}
            onNavigate={(href) => {
              setActive(href);
              setMenu(false);
            }}
          />
        </DialogContent>
      </Dialog>
      <main id="main-content" className="min-w-0 [container-type:inline-size] lg:ml-[232px]" tabIndex={-1}>
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="mx-auto max-w-[1550px] px-4 pb-8 sm:px-7 lg:px-8"
        >
          <Header menuButton={menuButton} onMenu={() => setMenu(true)} />
          <WorkspaceLauncher sample={sample} />
          <SampleTour sample={sample} />
          {sample ? <section className="mx-auto w-full max-w-[1280px] lg:w-[84%]" aria-labelledby="workspace-analytics">
            <AnalyticsHeader
              loading={loading}
              onRefresh={() => {
                setLoading(true);
                void load(true);
                void checkConnection();
              }}
            />
            <div aria-busy={loading} className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <QualityTrendChart evaluations={evaluations} />
                <FailureModesList modes={data?.failureModes} />
              </div>
              <div className="grid gap-4 min-[460px]:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                  <StatCard key={index} metric={metrics?.[index]} />
                ))}
              </div>
              <EvaluationCharts
                modes={data?.failureModes}
                dimensions={data?.qualityDimensions}
              />
              <FlightCharts />
              <RecentEvaluationsTable evaluations={evaluations} />
            </div>
          </section> : <LiveOverview />}
        </motion.div>
      </main>
    </div>
  );
}
