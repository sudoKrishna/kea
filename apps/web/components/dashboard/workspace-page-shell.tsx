"use client";

import { workspaceFetch } from "../../lib/workspace-session";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { apiUrl, Sidebar } from "./sidebar";
import { Header } from "./header";
import { Dialog, DialogContent } from "../ui/dialog";
import { Button } from "../ui/primitives";

export function WorkspacePageShell({
  title,
  description,
  active,
  loading = false,
  sample = false,
  onRefresh,
  children,
}: {
  title: string;
  description: string;
  active: string;
  loading?: boolean;
  sample?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [connection, setConnection] = useState<"checking" | "connected" | "offline">("checking");

  useEffect(() => {
    const controller = new AbortController();
    workspaceFetch(`${apiUrl}/health`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]) })
      .then((response) => setConnection(response.ok ? "connected" : "offline"))
      .catch(() => { if (!controller.signal.aborted) setConnection("offline"); });
    return () => controller.abort();
  }, []);

  return (
    <div className="dashboard-shell min-h-screen bg-background font-[family-name:var(--font-geist-sans)] text-foreground">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-[232px] lg:block">
        <Sidebar sample={sample} connection={connection} active={active} />
      </aside>
      <Dialog open={menu} onOpenChange={setMenu}>
        <DialogContent title="Workspace navigation" side returnFocus={menuButton}>
          <Sidebar sample={sample} connection={connection} active={active} onNavigate={() => setMenu(false)} />
        </DialogContent>
      </Dialog>
      <main id="main-content" className="min-w-0 [container-type:inline-size] lg:ml-[232px]" tabIndex={-1}>
        <div className="mx-auto max-w-[1550px] px-4 pb-8 sm:px-7 lg:px-8">
          <Header menuButton={menuButton} onMenu={() => setMenu(true)} />
          <div className="mx-auto max-w-[1280px] lg:w-[84%]">
            <header className="mb-7 mt-8 sm:mt-12">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-semibold tracking-[-0.045em] sm:text-[2.55rem] sm:leading-tight">{title}</h1>
                  <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {onRefresh && <Button onClick={onRefresh} disabled={loading}>
                    <RefreshCw size={15} aria-hidden className={loading ? "motion-safe:animate-spin" : undefined} />
                    Refresh
                  </Button>}
                </div>
              </div>
            </header>
            {sample && (
              <nav aria-label="Sample workspace" className="mb-4 flex flex-wrap items-center gap-4 rounded-lg border border-solid border-border bg-card p-3 text-sm">
                <strong>Sample data</strong>
                <Link href="/workspace?mode=sample" className="underline">Back to sample walkthrough</Link>
                <Link href={active} className="underline">Open live page</Link>
              </nav>
            )}
            {children}
            <footer className="mt-6 text-xs text-muted-foreground">Kea · Evaluation workspace</footer>
          </div>
        </div>
      </main>
    </div>
  );
}
