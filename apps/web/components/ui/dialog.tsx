"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { cn } from "../../lib/utils";

export const Dialog = DialogPrimitive.Root;

export function DialogContent({
  title,
  description,
  side = false,
  right = false,
  children,
  returnFocus,
}: {
  title: string;
  description?: string;
  side?: boolean;
  right?: boolean;
  children: ReactNode;
  returnFocus: RefObject<HTMLElement>;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/40" />
      <DialogPrimitive.Content
        {...(!description && { "aria-describedby": undefined })}
        onCloseAutoFocus={(event) => {
          if (returnFocus.current) {
            event.preventDefault();
            returnFocus.current.focus();
          }
        }}
        className={cn(
          "dashboard-dialog fixed z-50 overflow-y-auto border border-solid border-border bg-card text-foreground",
          side
            ? "inset-y-0 left-0 w-[min(232px,90vw)]"
            : right
              ? "inset-y-0 right-0 w-full max-w-xl p-5 shadow-xl sm:p-6"
              : "left-1/2 top-1/2 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl p-6 shadow-sm",
        )}
      >
        <DialogPrimitive.Title
          className={side ? "sr-only" : "pr-8 text-xl font-semibold"}
        >
          {title}
        </DialogPrimitive.Title>
        {description && (
          <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
            {description}
          </DialogPrimitive.Description>
        )}
        {children}
        <DialogPrimitive.Close
          aria-label="Close"
          className="absolute right-3 top-4 inline-flex size-10 items-center justify-center rounded-lg border-0 bg-transparent text-muted-foreground hover:bg-muted"
        >
          <X size={19} aria-hidden />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
