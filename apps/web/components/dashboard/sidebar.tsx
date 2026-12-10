"use client";

import {
  Boxes,
  Bird,
  Database,
  Settings2,
  UserRoundCheck,
  Zap,
  FlaskConical,
  Footprints,
  LayoutDashboard,
  MessagesSquare,
} from "lucide-react";
import Link from "next/link";
import { cn } from "../../lib/utils";

export type Connection = "checking" | "connected" | "offline";
export const apiUrl =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const navigation = [
  { name: "Overview", href: "/workspace", icon: LayoutDashboard },
  { name: "Evaluations", href: "#runs", icon: FlaskConical },
  { name: "Dataset review", href: "/datasets", icon: Database },
  { name: "Evaluators", href: "/control/evaluators", icon: Settings2 },
  { name: "Experiments", href: "/control/experiments", icon: FlaskConical },
  { name: "Judge calibration", href: "/control/reviews", icon: UserRoundCheck },
  { name: "Autopilot", href: "/control/autopilot", icon: Zap },
  { name: "Benchmark chat", href: "/benchmark", icon: MessagesSquare },
  { name: "Puzzle lab", href: "/puzzle", icon: Boxes },
  { name: "Locomotion Lab", href: "/locomotion", icon: Footprints },
  { name: "Sky Trials", href: "/flight", icon: Bird },
];

export function Sidebar({
  connection,
  active,
  onNavigate,
}: {
  connection: Connection;
  active: string;
  onNavigate?: (href: string) => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col border-r border-solid border-border bg-card px-4 py-6">
      <Link
        href="/"
        onClick={() => onNavigate?.("/")}
        className="mb-11 flex w-fit items-center gap-3 px-2"
      >
        <span
          aria-hidden
          className="grid size-10 place-items-center rounded-lg bg-primary text-xl font-bold text-primary-foreground"
        >
          K
        </span>
        <span className="text-lg font-semibold leading-tight">
          Kea
          <span className="mt-1 block text-[10px] font-semibold tracking-[0.13em] text-muted-foreground">
            EVALUATION STUDIO
          </span>
        </span>
      </Link>
      <nav aria-label="Workspace" className="min-h-0 flex-1 overflow-y-auto">
        <p className="mb-3 px-3 text-[10px] font-semibold tracking-[0.15em] text-muted-foreground">
          WORKSPACE
        </p>
        <ul className="list-none space-y-1">
          {navigation.map(({ name, href, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                onClick={() => onNavigate?.(href)}
                aria-current={
                  href === active
                    ? href === "/workspace"
                      ? "page"
                      : "location"
                    : undefined
                }
                className={cn(
                  "relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150",
                  href === active
                    ? "bg-accent text-accent-foreground before:absolute before:content-[''] before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon size={17} aria-hidden />
                <span className="flex-1">{name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div
        role="status"
        className="mt-5 border-t border-solid border-border px-2 pt-5"
      >
        <div className="flex items-center gap-2 text-xs font-medium">
          <span
            aria-hidden
            className={cn(
              "size-2 rounded-full",
              connection === "connected" ? "bg-success" : "bg-warning",
            )}
          />
          {connection === "connected"
            ? "API connected"
            : connection === "checking"
              ? "Checking API"
              : "API unavailable"}
        </div>
        <p className="mt-1 break-all pl-4 text-xs text-muted-foreground">
          {apiUrl}
        </p>
      </div>
    </div>
  );
}
