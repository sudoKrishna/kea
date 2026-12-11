"use client";

import {
  Activity,
  Bell,
  Bot,
  ChartLine,
  CircleAlert,
  FileText,
  Network,
  Plug,
  Users,
  Wrench,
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
  MessagesSquare,
  Search,
  Settings2,
  UserRoundCheck,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { sampleHref } from "../../lib/sample-mode";
import { cn } from "../../lib/utils";

export type Connection = "checking" | "connected" | "offline";
export const apiUrl =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const primaryLinks = [
  { name: "Account home", href: "/workspace", icon: LayoutDashboard },
  { name: "Recent evaluations", href: "/workspace#runs", icon: Clock3 },
  { name: "Golden datasets", href: "/datasets", icon: Database },
];

export const analyzeLinks = [
  { name: "Users", href: "/workspace/users", icon: Users },
  { name: "Patterns", href: "/workspace/patterns", icon: ChartLine },
];

export const observeLinks = [
  { name: "Architecture", href: "/workspace/architecture", icon: Network },
  { name: "Tools", href: "/workspace/tools", icon: Wrench },
  { name: "Errors", href: "/workspace/errors", icon: CircleAlert },
  { name: "Logs", href: "/workspace/logs", icon: FileText },
];

export const improveLinks = [
  { name: "Alerts", href: "/workspace/alerts", icon: Bell },
  { name: "Autopilot", href: "/control/autopilot", icon: Zap },
  { name: "Integrations", href: "/workspace/integrations", icon: Plug },
];

export const evaluationLinks = [
  { name: "Online evals", href: "/control/evaluators", icon: Settings2 },
  { name: "Judge calibration", href: "/control/reviews", icon: UserRoundCheck },
  { name: "Offline evals", href: "/control/experiments", icon: FlaskConical },
];

export const buildLinks = [
  { name: "AI app playground", href: "/playground", icon: Bot },
  { name: "Benchmark chat", href: "/benchmark", icon: MessagesSquare },
  { name: "Puzzle lab", href: "/puzzle", icon: Boxes },
  { name: "Locomotion Lab", href: "/locomotion", icon: Footprints },
  { name: "Sky Trials", href: "/flight", icon: Bird },
];
const settingsLink = { name: "API keys", href: "/settings/api-keys", icon: Settings2 };

type NavItem = { name: string; href: string; icon: LucideIcon };

export function Sidebar({
  connection,
  active,
  onNavigate,
  sample = false,
}: {
  connection: Connection;
  active: string;
  sample?: boolean;
  onNavigate?: (href: string) => void;
}) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const normalizedQuery = query.trim().toLowerCase();

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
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
  const insights = [
    { title: "Analyze", links: filterLinks(analyzeLinks) },
    { title: "Observe", links: filterLinks(observeLinks) },
    { title: "Improve", links: filterLinks(improveLinks) },
  ].filter(({ links }) => links.length > 0);
  const hasResults = [visiblePrimary, visibleEvaluation, visibleBuild, visibleSettings, ...insights.map(({ links }) => links)].some((links) => links.length > 0);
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
          href={sampleHref(item.href, sample)}
          onClick={() => onNavigate?.(item.href)}
          aria-current={selected ? "page" : undefined}
          className={cn(
            "group flex min-h-8 items-center gap-2 rounded-lg border border-solid px-2.5 text-[13px] font-medium transition-colors duration-150",
            selected
              ? "border-[color:var(--blue-border)] bg-primary text-white"
              : "border-transparent text-[#b8b8b8] hover:border-[color:var(--blue-border)] hover:bg-primary hover:text-white",
          )}
        >
          <Icon size={16} strokeWidth={1.7} aria-hidden className="shrink-0 opacity-75 group-hover:opacity-100" />
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          {item.href === "/workspace#runs" && <ChevronRight size={14} aria-hidden className="text-[#666]" />}
        </Link>
      </li>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col border-r border-solid border-[#242424] bg-[#030303] text-[#f5f5f5]">
      <Link
        href={sampleHref("/workspace", sample)}
        onClick={() => onNavigate?.("/workspace")}
        className="workspace-sidebar-brand flex min-h-[76px] shrink-0 items-center gap-2.5 px-4 transition-colors hover:bg-[#0a0a0a]"
      >
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#363636] bg-[#171717] text-sm font-semibold text-white">K</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">Default workspace</span>
          <span className="mt-1 block text-[11px] text-[#858585]">Kea evaluation studio</span>
        </span>
        <ChevronDown size={15} aria-hidden className="text-[#777]" />
      </Link>

      <div className="px-3 pb-2 pt-3">
        <label className="flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-2.5 text-[#888] focus-within:text-[#c5c5c5]">
          <Search size={15} aria-hidden className="shrink-0" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Quick search..."
            aria-label="Search workspace navigation"
            className="min-w-0 flex-1 bg-transparent text-[12px] text-white outline-none placeholder:text-[#858585] focus-visible:!outline-none"
          />
          <kbd className="hidden rounded border border-[#333] px-1.5 py-0.5 text-[10px] text-[#777] sm:block">Ctrl K</kbd>
        </label>
      </div>

      <nav aria-label="Workspace" className="min-h-0 flex-1 overflow-y-auto px-2 pb-2 [scrollbar-width:none]">
        {visiblePrimary.length > 0 && (
          <ul className="list-none space-y-0.5">{visiblePrimary.map(renderLink)}</ul>
        )}

        {insights.map(({ title, links }) => (
          <section key={title} className="mt-4">
            {!filtering && <h2 className="mb-1 px-2.5 text-[11px] font-medium text-[#999]">{title}</h2>}
            <ul className="list-none space-y-0.5">{links.map(renderLink)}</ul>
          </section>
        ))}

        {visibleEvaluation.length > 0 && (
          <section className="mt-4">
            {!filtering && (
              <h2 className="mb-1 flex items-center gap-2 px-2.5 text-[11px] font-medium text-[#999]">
                <Activity size={15} strokeWidth={1.7} aria-hidden />
                Evaluation
              </h2>
            )}
            <ul className="ml-4 list-none space-y-0.5 border-l border-[#3a3a3a] pl-2">
              {visibleEvaluation.map(renderLink)}
            </ul>
          </section>
        )}

        {visibleBuild.length > 0 && (
          <section className="mt-4">
            {!filtering && <h2 className="mb-2 px-3 text-[11px] font-medium text-[#777]">Build</h2>}
            <ul className="list-none space-y-0.5">{visibleBuild.map(renderLink)}</ul>
          </section>
        )}

        {visibleSettings.length > 0 && <section className="mt-4 border-t border-[#242424] pt-3">
          {!filtering && <h2 className="mb-2 px-3 text-[11px] font-medium text-[#777]">Settings</h2>}
          <ul className="list-none space-y-0.5">{visibleSettings.map(renderLink)}</ul>
        </section>}

        {!hasResults && <p className="px-3 py-6 text-xs text-[#777]">No pages match “{query}”.</p>}
      </nav>

      <div className="px-3 pb-2">
        <a
          href="https://github.com/sudoKrishna/kea/issues"
          className="flex min-h-8 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium text-[#b8b8b8] transition-colors hover:bg-[#141414] hover:text-white"
        >
          <LifeBuoy size={16} strokeWidth={1.7} aria-hidden className="shrink-0 text-[#858585]" />
          Support
        </a>
      </div>
      <div role="status" className="border-t border-[#242424] px-4 py-3">
        <div className="flex items-center gap-2 text-[11px] font-medium text-[#c0c0c0]">
          <span aria-hidden className={cn("size-2 rounded-full", connection === "connected" ? "bg-emerald-500" : connection === "checking" ? "bg-amber-400" : "bg-[#666]")} />
          {connection === "connected" ? "API connected" : connection === "checking" ? "Checking API" : "API unavailable"}
        </div>
        <p className="mt-1 break-all pl-4 text-[10px] text-[#737373]">{apiUrl}</p>
      </div>
    </div>
  );
}
