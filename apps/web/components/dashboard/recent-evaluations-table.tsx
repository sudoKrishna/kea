import { formatDate, type Evaluation } from "../../lib/mock-data";
import { Badge, Card, Skeleton, Table } from "../ui/primitives";

const headings = [
  "Status",
  "Version / Model",
  "Quality",
  "Confidence",
  "Latency",
  "Created",
];
const tones = {
  succeeded: "success",
  failed: "danger",
  queued: "warning",
} as const;

export function RecentEvaluationsTable({
  evaluations,
}: {
  evaluations?: Evaluation[];
}) {
  return (
    <Card id="runs" aria-labelledby="runs-heading" className="scroll-mt-5">
      <div className="flex items-start justify-between gap-3 p-5">
        <div>
          <h2 id="runs-heading" className="text-base font-semibold">
            Recent evaluations
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Latest judge results and model versions
          </p>
        </div>
        {evaluations && (
          <Badge className="text-[10px] tracking-wide">
            {evaluations.length} {evaluations.length === 1 ? "RUN" : "RUNS"}
          </Badge>
        )}
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label="Evaluation results"
        className="overflow-x-auto rounded-b-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Table>
          <thead className="bg-muted text-muted-foreground">
            <tr>
              {headings.map((heading) => (
                <th
                  key={heading}
                  scope="col"
                  className="px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {evaluations
              ? evaluations.map((run) => (
                  <tr
                    key={run.id}
                    className="border-b border-solid border-border transition-colors duration-150 last:border-b-0 hover:bg-muted [&>td]:px-5 [&>td]:py-3"
                  >
                    <td>
                      <Badge tone={tones[run.status]}>
                        <span
                          aria-hidden
                          className="size-1.5 rounded-full bg-current"
                        />
                        {run.status}
                      </Badge>
                    </td>
                    <td>
                      <span className="block min-w-28 max-w-64 break-words font-semibold">
                        {run.version}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {run.model}
                      </span>
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {run.quality === null ? (
                        "—"
                      ) : (
                        <>
                          <strong>{run.quality.toFixed(1)}</strong>{" "}
                          <span className="text-xs text-muted-foreground">
                            / 5.0
                          </span>
                        </>
                      )}
                    </td>
                    <td className="tabular-nums">
                      {run.confidence === null ? "—" : `${run.confidence}%`}
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {run.latencyMs === null
                        ? "—"
                        : `${(run.latencyMs / 1000).toFixed(2)} s`}
                    </td>
                    <td className="whitespace-nowrap text-xs text-muted-foreground">
                      <time dateTime={run.createdAt}>
                        {formatDate(run.createdAt)}
                      </time>
                    </td>
                  </tr>
                ))
              : Array.from({ length: 4 }, (_, index) => (
                  <tr key={index} aria-hidden="true">
                    {headings.map((heading) => (
                      <td key={heading} className="px-5 py-4">
                        <Skeleton className="h-5 w-full" />
                      </td>
                    ))}
                  </tr>
                ))}
            {evaluations?.length === 0 && (
              <tr>
                <td
                  colSpan={headings.length}
                  className="p-5 text-sm text-muted-foreground"
                >
                  No evaluations yet.
                </td>
              </tr>
            )}
          </tbody>
        </Table>
      </div>
    </Card>
  );
}
