"use client";

import * as Popover from "@radix-ui/react-popover";
import { Bell, UserRound } from "lucide-react";
import Link from "next/link";
import { Button } from "../ui/primitives";

const panelClass = "z-50 w-56 rounded-lg border border-border bg-card p-3 text-sm text-card-foreground shadow-lg";

export function WorkspaceActions() {
  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button className="size-9 px-0" aria-label="Notifications">
            <Bell size={17} aria-hidden />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={8} className={panelClass} aria-label="Notifications">
            <p className="font-medium">Notifications</p>
            <p className="mt-1 text-muted-foreground">No notifications yet.</p>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button className="size-9 px-0" aria-label="Account">
            <UserRound size={17} aria-hidden />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={8} className={panelClass} aria-label="Account">
            <p className="font-medium">Account</p>
            <p className="mt-1 text-muted-foreground">This workspace uses guest access.</p>
            <Link href="/settings/api-keys" className="mt-2 block rounded-md px-2 py-1.5 hover:bg-muted">
              API keys
            </Link>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
