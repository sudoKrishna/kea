"use client";

import { ArrowRight, ArrowUpRight, Search } from "lucide-react";
import Link from "next/link";
import { sampleHref } from "../../lib/sample-mode";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { analyzeLinks, buildLinks, evaluationLinks, improveLinks, observeLinks, primaryLinks } from "./sidebar";

const groups = [
  { title: "Your workspace", links: primaryLinks },
  { title: "Traffic insights", links: [...analyzeLinks, ...observeLinks] },
  { title: "Evaluation tools", links: evaluationLinks },
  { title: "Build and improve", links: [...improveLinks, ...buildLinks] },
];

const tools = groups.flatMap(({ title, links }) =>
  links.map((link) => ({ ...link, group: title })),
);
const recentKey = "kea.workspace.recent-tools";

export function WorkspaceLauncher({ sample = false }: { sample?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const query = search.trim().toLowerCase();
  const matches = query
    ? tools.filter(({ name, group }) => `${name} ${group}`.toLowerCase().includes(query))
    : recent.length ? recent.flatMap((href) => tools.filter((tool) => tool.href === href)) : tools.slice(0, 5);
  const active = open ? matches[selected] : undefined;

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
      if (Array.isArray(saved)) setRecent(saved.filter((href) => typeof href === "string"));
    } catch {
      // Search is still available without browser storage.
    }

    function focusSearch(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    }

    window.addEventListener("keydown", focusSearch, true);
    return () => window.removeEventListener("keydown", focusSearch, true);
  }, []);

  useEffect(() => {
    if (active) document.getElementById(`${listId}-${selected}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId, selected]);

  function remember(href: string) {
    const next = [href, ...recent.filter((item) => item !== href)].slice(0, 5);
    setRecent(next);
    try {
      localStorage.setItem(recentKey, JSON.stringify(next));
    } catch {
      // Keep the current session's recent tools.
    }
  }

  function choose(href: string) {
    remember(href);
    setOpen(false);
    setSearch("");
    setSelected(0);
    router.push(sampleHref(href, sample));
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (open && matches.length) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setSelected((index) => (index + step + matches.length) % matches.length);
      }
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      choose(active.href);
    }
  }

  return (
    <section aria-labelledby="workspace-title" className="mx-auto mb-12 max-w-[1180px] pt-8 sm:mb-16 sm:pt-12">
      <h1 id="workspace-title" className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
        Shipping today?
      </h1>
      <div className="relative z-10 mx-auto mt-6 max-w-[960px]">
        <div className="rounded-[14px] border border-solid border-zinc-400 bg-black p-1 dark:border-zinc-700">
          <label className="flex min-h-10 items-center gap-2 rounded-[9px] border border-solid border-zinc-400 bg-card px-3 text-muted-foreground focus-within:border-zinc-500 dark:border-zinc-700 dark:focus-within:border-zinc-500">
            <Search size={19} aria-hidden className="shrink-0" />
            <span className="sr-only">Search workspace tools</span>
            <input
              ref={input}
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-activedescendant={active ? `${listId}-${selected}` : undefined}
              value={search}
              onFocus={() => setOpen(true)}
              onClick={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={navigate}
              onChange={(event) => {
                setSearch(event.target.value);
                setSelected(0);
                setOpen(true);
              }}
              placeholder="Search workspace tools"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:!outline-none"
            />
            <kbd aria-hidden className="hidden rounded bg-muted px-1.5 py-0.5 text-xs sm:block">Ctrl K</kbd>
          </label>
        </div>
        {open && (
          <div className="absolute inset-x-0 top-full mt-1 overflow-hidden rounded-xl border border-solid border-border bg-card shadow-xl">
            <p className="px-4 pb-1 pt-3 text-xs font-medium text-muted-foreground">
              {query ? "Search results" : recent.length ? "Recent tools" : "Suggested tools"}
            </p>
            <ul id={listId} role="listbox" aria-label="Workspace tools" className="max-h-[min(20rem,40dvh)] overflow-y-auto px-2 pb-2">
              {matches.map(({ href, name, icon: Icon, group }, index) => (
                <li
                  key={href}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={selected === index}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => choose(href)}
                  className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-sm aria-selected:bg-primary aria-selected:text-white"
                >
                  <Icon size={16} aria-hidden className="shrink-0 text-muted-foreground" />
                  <span>{name}</span>
                  <span className="hidden text-xs text-current opacity-75 sm:inline">{group}</span>
                  {selected === index && <ArrowRight size={15} aria-hidden className="ml-auto shrink-0 text-muted-foreground" />}
                </li>
              ))}
            </ul>
            {matches.length === 0 && (
              <p role="status" className="px-4 pb-4 pt-2 text-sm text-muted-foreground">No workspace tools match your search.</p>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-solid border-border px-4 py-2 text-xs text-muted-foreground">
              <span><kbd>↑ ↓</kbd> Navigate</span>
              <span><kbd>Enter</kbd> Open</span>
              <span><kbd>Esc</kbd> Close</span>
            </div>
          </div>
        )}
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map(({ title, links }) => (
          <section key={title} className="rounded-2xl bg-muted/60 p-3">
            <h2 className="px-3 pb-2 pt-1 text-xs font-semibold text-muted-foreground">{title}</h2>
            <ul>
              {links.map(({ name, href, icon: Icon }) => (
                <li key={href}>
                  <Link href={sampleHref(href, sample)} onClick={() => remember(href)} className="group flex min-h-10 items-center gap-3 rounded-lg border border-solid border-transparent px-3 text-sm hover:border-[color:var(--blue-border)] hover:bg-primary hover:text-white">
                    <Icon size={16} aria-hidden className="shrink-0 text-muted-foreground" />
                    {name}
                    <ArrowUpRight size={14} aria-hidden className="ml-auto shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
