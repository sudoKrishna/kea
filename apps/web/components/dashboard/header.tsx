"use client";

import { Menu, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button } from "../ui/primitives";
import type { RefObject } from "react";

import { WorkspaceActions } from "./workspace-actions";

export function Header({
  onMenu,
  menuButton,
}: {
  menuButton: RefObject<HTMLButtonElement>;
  onMenu: () => void;
}) {
  return (
    <header>
      <div className="workspace-header-row flex min-h-16 items-center gap-2 lg:min-h-[76px]">
        <Button
          ref={menuButton}
          onClick={onMenu}
          className="size-10 px-0 lg:hidden"
          aria-label="Open workspace menu"
        >
          <Menu size={19} aria-hidden />
        </Button>
        <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground sm:text-[11px]">
          KEA WORKSPACE
        </p>
        <div className="ml-auto flex items-center gap-3">
          <Link href="/benchmark" className="whitespace-nowrap rounded-md px-2 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
            Benchmark chat
          </Link>
          <WorkspaceActions />
        </div>
      </div>
    </header>
  );
}

export function AnalyticsHeader({ loading, onRefresh }: { loading: boolean; onRefresh: () => void }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 id="workspace-analytics" className="text-xl font-semibold tracking-tight">Evaluation analytics</h2>
        <p className="mt-1 text-xs text-muted-foreground">Sample evaluation data</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} aria-hidden className={loading ? "motion-safe:animate-spin" : undefined} />
          Refresh
        </Button>
      </div>
    </div>
  );
}
