"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { apiUrl, Sidebar } from "./sidebar";
import { ThemeSwitch } from "./theme-switch";
import { WorkspaceActions } from "./workspace-actions";
import { Button } from "../ui/primitives";

export function WorkspacePageShell({
  title,
  description,
  active,
  loading = false,
  onRefresh,
  children,
}: {
  title: string;
  description: string;
  active: string;
  loading?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}) {
  const [connection, setConnection] = useState<"checking" | "connected" | "offline">("checking");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiUrl}/health`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]) })
      .then((response) => setConnection(response.ok ? "connected" : "offline"))
      .catch(() => { if (!controller.signal.aborted) setConnection("offline"); });
    return () => controller.abort();
  }, []);

  return (
    <div className="dashboard-shell min-h-screen bg-background font-[family-name:var(--font-geist-sans)] text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[280px] lg:block">
        <Sidebar connection={connection} active={active} />
      </aside>
      <main id="main-content" className="min-w-0 lg:ml-[280px]" tabIndex={-1}>
        <div className="mx-auto max-w-[1550px] px-4 pb-8 pt-5 sm:px-7 lg:px-8 lg:pt-7">
          <header className="mb-7">
            <div className="mb-5 flex items-center gap-2 border-b border-border pb-3">
              <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground sm:text-[11px]">
                EVALUATION WORKSPACE <span className="mx-1">/</span> {title.toUpperCase()}
              </p>
              <WorkspaceActions />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-3xl font-semibold tracking-[-0.045em] sm:text-[2.55rem] sm:leading-tight">{title}</h1>
                <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ThemeSwitch />
                {onRefresh && <Button onClick={onRefresh} disabled={loading}>
                  <RefreshCw size={15} aria-hidden className={loading ? "motion-safe:animate-spin" : undefined} />
                  Refresh
                </Button>}
              </div>
            </div>
          </header>
          <nav aria-label="Workspace pages" className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1 lg:hidden">
            {[
              ["Overview", "/workspace"], ["Datasets", "/datasets"], ["Evaluators", "/control/evaluators"],
              ["Experiments", "/control/experiments"], ["Reviews", "/control/reviews"], ["Autopilot", "/control/autopilot"], ["API keys", "/settings/api-keys"],
            ].map(([label, href]) => <a key={href} href={href} aria-current={active === href ? "page" : undefined} className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${active === href ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>{label}</a>)}
            <a href="https://github.com/sudoKrishna/kea/issues" className="whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">Support</a>
          </nav>
          {children}
          <footer className="mt-6 text-xs text-muted-foreground">Kea · Evaluation workspace</footer>
        </div>
      </main>
    </div>
  );
}
