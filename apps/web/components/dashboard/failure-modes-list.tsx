import type { FailureMode } from "../../lib/mock-data";
import { Badge, Card, Skeleton } from "../ui/primitives";

export function FailureModesList({ modes }: { modes?: FailureMode[] }) {
  return (
    <Card aria-labelledby="failure-heading" className="p-5">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 id="failure-heading" className="text-base font-semibold">
            Failure modes
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Most common judge findings
          </p>
        </div>
        <Badge className="text-[10px] tracking-wide">TOP 5</Badge>
      </div>
      <ol className="list-none">
        {modes
          ? [...modes]
              .sort((first, second) => second.count - first.count)
              .slice(0, 5)
              .map(({ name, count }) => (
                <li
                  key={name}
                  className="flex min-h-10 items-center justify-between gap-3 border-b border-solid border-border py-2 text-sm last:border-b-0"
                >
                  <span>{name}</span>
                  <Badge className="justify-center px-2 tabular-nums">
                    {count}
                  </Badge>
                </li>
              ))
          : Array.from({ length: 5 }, (_, index) => (
              <li key={index} className="py-2.5">
                <Skeleton className="h-5 w-full" />
              </li>
            ))}
      </ol>
      {modes?.length === 0 && (
        <p className="py-6 text-sm text-muted-foreground">
          No failure modes recorded.
        </p>
      )}
    </Card>
  );
}
