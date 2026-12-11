"use client";

import {
  Activity,
  Bird,
  Boxes,
  ChevronDown,
  ChevronRight,
  Clock3,
  Database,
  FlaskConical,
  Footprints,
  LayoutDashboard,
  LifeBuoy,
  KeyRound,
  MessagesSquare,
  Search,
  Settings2,
  UserRoundCheck,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";

export type Connection = "checking" | "connected" | "offline";
export const apiUrl =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const primaryLinks = [
  { name: "Account home", href: "/workspace", icon: LayoutDashboard },
  { name: "Recent evaluations", href: "/workspace#runs", icon: Clock3 },
  { name: "Golden datasets", href: "/datasets", icon: Database },
];

const evaluationLinks = [
  { name: "Evaluator studio", href: "/control/evaluators", icon: Settings2 },
  { name: "Judge calibration", href: "/control/reviews", icon: UserRoundCheck },
  { name: "Experiments", href: "/control/experiments", icon: FlaskConical },
  { name: "Autopilot", href: "/control/autopilot", icon: Zap },
];

const buildLinks = [
  { name: "Benchmark chat", href: "/benchmark", icon: MessagesSquare },
  { name: "Puzzle lab", href: "/puzzle", icon: Boxes },
  { name: "Locomotion Lab", href: "/locomotion", icon: Footprints },
  { name: "Sky Trials", href: "/flight", icon: Bird },
];
const settingsLink = { name: "API keys", href: "/settings/api-keys", icon: KeyRound };

type NavItem = { name: string; href: string; icon: LucideIcon };

export function Sidebar({
  connection,
  active,
  onNavigate,
}: {
  connection: Connection;
  active: string;
  onNavigate?: (href: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [evaluationOpen, setEvaluationOpen] = useState(true);
  const searchRef = useRef<HTMLInputElement>(null);
  const normalizedQuery = query.trim().toLowerCase();

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        if (searchRef.current?.offsetParent !== null) {
          event.preventDefault();
          searchRef.current?.focus();
        }
      }
      if (event.key === "Escape" && document.activeElement === searchRef.current) {
        setQuery("");
        searchRef.current?.blur();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const filterLinks = (links: NavItem[]) =>
    links.filter((item) => item.name.toLowerCase().includes(normalizedQuery));
  const visiblePrimary = filterLinks(primaryLinks);
  const visibleEvaluation = filterLinks(evaluationLinks);
  const visibleBuild = filterLinks(buildLinks);
  const visibleSettings = filterLinks([settingsLink]);
  const hasResults = visiblePrimary.length + visibleEvaluation.length + visibleBuild.length + visibleSettings.length > 0;
  const filtering = normalizedQuery.length > 0;

  function isActive(href: string) {
    return active === href || (href === "/workspace#runs" && active === "#runs");
  }

  function renderLink(item: NavItem) {
    const Icon = item.icon;
    const selected = isActive(item.href);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={() => onNavigate?.(item.href)}
          aria-current={selected ? "page" : undefined}
          className={cn(
            "group flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors duration-150",
            selected
              ? "bg-[#1b1b1b] text-white"
              : "text-[#b8b8b8] hover:bg-[#141414] hover:text-white",
          )}
        >
          <Icon size={16} strokeWidth={1.7} aria-hidden className="shrink-0 text-[#858585] group-hover:text-[#c8c8c8]" />
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          {item.href === "/workspace#runs" && <ChevronRight size={14} aria-hidden className="text-[#666]" />}
        </Link>
      </li>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col border-r border-solid border-[#242424] bg-[#030303] text-[#f5f5f5]">
      <Link
        href="/workspace"
        onClick={() => onNavigate?.("/workspace")}
        className="flex min-h-[76px] items-center gap-3 border-b border-[#363636] px-5 transition-colors hover:bg-[#0a0a0a]"
      >
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#363636] bg-[#171717] text-sm font-semibold text-white">K</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">Default workspace</span>
          <span className="mt-1 block text-[11px] text-[#858585]">Kea evaluation studio</span>
        </span>
        <ChevronDown size={15} aria-hidden className="text-[#777]" />
      </Link>

      <div className="px-4 pb-3 pt-4">
        <label className="flex h-10 items-center gap-2.5 rounded-lg border border-[#303030] bg-[#111111] px-3 text-[#888] transition-colors focus-within:border-[#555] focus-within:text-[#c5c5c5]">
          <Search size={15} aria-hidden className="shrink-0" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Quick search..."
            aria-label="Search workspace navigation"
            className="min-w-0 flex-1 bg-transparent text-[12px] text-white outline-none placeholder:text-[#858585]"
          />
          <kbd className="hidden rounded border border-[#333] px-1.5 py-0.5 text-[10px] text-[#777] sm:block">Ctrl K</kbd>
        </label>
      </div>

      <nav aria-label="Workspace" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {visiblePrimary.length > 0 && (
          <ul className="list-none space-y-1">{visiblePrimary.map(renderLink)}</ul>
        )}

        {visibleEvaluation.length > 0 && (
          <section className="mt-5">
            {!filtering && (
              <button
                type="button"
                aria-expanded={evaluationOpen}
                onClick={() => setEvaluationOpen((open) => !open)}
                className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-[#c9c9c9] transition-colors hover:bg-[#111] hover:text-white"
              >
                <Activity size={16} strokeWidth={1.7} aria-hidden className="text-[#858585]" />
                <span className="flex-1 text-left">Evaluation</span>
                <span className="rounded-full border border-[#3a3a3a] px-1.5 py-0.5 text-[9px] text-[#a5a5a5]">TOOLS</span>
                {evaluationOpen ? <ChevronDown size={14} aria-hidden className="text-[#777]" /> : <ChevronRight size={14} aria-hidden className="text-[#777]" />}
              </button>
            )}
            {(evaluationOpen || filtering) && (
              <ul className="ml-[19px] mt-1 list-none space-y-1 border-l border-[#3a3a3a] pl-3">
                {visibleEvaluation.map(renderLink)}
              </ul>
            )}
          </section>
        )}

        {visibleBuild.length > 0 && (
          <section className="mt-6">
            {!filtering && <h2 className="mb-2 px-3 text-[11px] font-medium text-[#777]">Build</h2>}
            <ul className="list-none space-y-1">{visibleBuild.map(renderLink)}</ul>
          </section>
        )}

        {visibleSettings.length > 0 && <section className="mt-6 border-t border-[#242424] pt-3">
          {!filtering && <h2 className="mb-2 px-3 text-[11px] font-medium text-[#777]">Settings</h2>}
          <ul className="list-none space-y-1">{visibleSettings.map(renderLink)}</ul>
        </section>}

        {!hasResults && <p className="px-3 py-6 text-xs text-[#777]">No pages match “{query}”.</p>}
      </nav>

      <div className="px-3 pb-2">
        <a
          href="https://github.com/sudoKrishna/kea/issues"
          className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-[#b8b8b8] transition-colors hover:bg-[#141414] hover:text-white"
        >
          <LifeBuoy size={16} strokeWidth={1.7} aria-hidden className="shrink-0 text-[#858585]" />
          Support
        </a>
      </div>
      <div role="status" className="border-t border-[#242424] px-5 py-4">
        <div className="flex items-center gap-2 text-[11px] font-medium text-[#c0c0c0]">
          <span aria-hidden className={cn("size-2 rounded-full", connection === "connected" ? "bg-emerald-500" : connection === "checking" ? "bg-amber-400" : "bg-[#666]")} />
          {connection === "connected" ? "API connected" : connection === "checking" ? "Checking API" : "API unavailable"}
        </div>
        <p className="mt-1 break-all pl-4 text-[10px] text-[#737373]">{apiUrl}</p>
      </div>
    </div>
  );
}
