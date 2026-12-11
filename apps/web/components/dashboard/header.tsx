"use client";

import { Menu, RefreshCw } from "lucide-react";
import { Button } from "../ui/primitives";
import type { RefObject } from "react";
import { cn } from "../../lib/utils";

import { ThemeSwitch } from "./theme-switch";
import { WorkspaceActions } from "./workspace-actions";

export function Header({
  loading,
  onRefresh,
  onMenu,
  menuButton,
}: {
  loading: boolean;
  menuButton: RefObject<HTMLButtonElement>;
  onRefresh: () => void;
  onMenu: () => void;
}) {
  return (
    <header className="mb-7">
      <div className="mb-5 flex items-center gap-2 border-b border-border pb-3">
        <Button
          ref={menuButton}
          onClick={onMenu}
          className="size-10 px-0 lg:hidden"
          aria-label="Open workspace menu"
        >
          <Menu size={19} aria-hidden />
        </Button>
        <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground sm:text-[11px]">
          EVALUATION WORKSPACE <span className="mx-1">/</span> OVERVIEW
        </p>
        <WorkspaceActions />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.045em] sm:text-[2.55rem] sm:leading-tight">
            Evaluation overview
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Track answer quality and catch regressions before they ship.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ThemeSwitch />
          <Button onClick={onRefresh} disabled={loading}>
            <RefreshCw
              size={15}
              aria-hidden
              className={cn(loading && "motion-safe:animate-spin")}
            />{" "}
            Refresh
          </Button>
        </div>
      </div>
    </header>
  );
}
