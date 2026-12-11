import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/utils";

export function Card({
  className,
  ...props
}: ComponentPropsWithoutRef<"section">) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-xl border border-solid border-border bg-card text-card-foreground shadow-sm",
        className,
      )}
      {...props}
    />
  );
}

export const buttonStyles =
  "inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-solid px-3.5 text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60";
export const Button = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<"button"> & { variant?: "primary" | "outline" }
>(function Button(
  { className, variant = "outline", type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        buttonStyles,
        variant === "primary"
          ? "border-[color:var(--blue-border)] bg-primary text-primary-foreground hover:bg-[var(--blue-border)]"
          : "border-border bg-card text-foreground hover:border-[color:var(--blue-border)] hover:bg-primary hover:text-white",
        className,
      )}
      {...props}
    />
  );
});

const tones = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-[var(--success-soft)] text-[var(--success-text)]",
  danger: "bg-[var(--danger-soft)] text-[var(--danger-text)]",
  warning: "bg-[var(--warning-soft)] text-[var(--warning-text)]",
};

export function Badge({
  className,
  tone = "neutral",
  ...props
}: ComponentPropsWithoutRef<"span"> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-md bg-muted motion-safe:animate-pulse", className)}
    />
  );
}

export function Table(props: ComponentPropsWithoutRef<"table">) {
  return (
    <table
      className="w-full min-w-[690px] border-collapse text-left text-sm"
      {...props}
    />
  );
}
