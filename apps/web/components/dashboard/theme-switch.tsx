"use client";

import { Moon } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "../ui/primitives";

const subscribe = () => () => {};

export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  return (
    <Button
      role="switch"
      aria-checked={hydrated && resolvedTheme === "dark"}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Moon size={15} aria-hidden />
      Dark mode
      <span
        aria-hidden
        className="relative h-4 w-7 rounded-full bg-muted-foreground dark:bg-primary"
      >
        <span className="absolute left-0.5 top-0.5 size-3 rounded-full bg-white transition-transform duration-150 motion-reduce:transition-none dark:translate-x-3 dark:bg-primary-foreground" />
      </span>
    </Button>
  );
}
