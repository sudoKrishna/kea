"use client";

import { ChevronDown, Clock3 } from "lucide-react";
import Markdown from "react-markdown";
import {
  dimensionNames,
  providerNames,
  type BenchmarkAnswer,
  type BenchmarkUsage,
} from "../../lib/benchmark";
import { Badge } from "../ui/primitives";
import { ProviderMark } from "./provider-mark";

function formatUsage(usage: BenchmarkUsage) {
  return [
    `${(usage.latencyMs / 1000).toFixed(1)} s`,
    usage.outputTokens === null
      ? null
      : `${usage.outputTokens.toLocaleString()} output tokens`,
    usage.costUsd === null ? null : `$${usage.costUsd.toFixed(5)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function AnswerCard({
  answer,
  winner,
}: {
  answer: BenchmarkAnswer;
  winner: boolean;
}) {
  const qualified =
    answer.status === "answered" && answer.judgments.length >= 2;
  return (
    <details className="group/answer border-b border-solid border-border last:border-b-0">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted sm:px-4 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-solid border-border bg-card">
          <ProviderMark provider={answer.provider} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">
            {providerNames[answer.provider]}
          </span>
          <span
            className="mt-0.5 block truncate text-xs text-muted-foreground"
            title={answer.model}
          >
            {answer.model}
          </span>
        </span>
        {answer.status === "failed" ? (
          <Badge tone="warning">Unavailable</Badge>
        ) : answer.overall !== null ? (
          <Badge tone={winner ? "success" : "neutral"} className="tabular-nums">
            {answer.overall.toFixed(2)} / 5
          </Badge>
        ) : (
          <Badge>Unscored</Badge>
        )}
        <ChevronDown
          size={16}
          aria-hidden
          className="shrink-0 text-muted-foreground transition-transform group-open/answer:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="benchmark-reveal border-t border-solid border-border">
        {answer.status === "failed" ? (
          <p className="p-4 text-sm text-muted-foreground">{answer.reason}</p>
        ) : (
          <>
            <div
              tabIndex={0}
              role="region"
              aria-label={`${answer.model} answer`}
              className="max-h-[24rem] overflow-auto p-4 text-sm leading-relaxed [overflow-wrap:anywhere] [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-solid [&_blockquote]:border-border [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_p+p]:mt-3 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:px-0 [&_ul]:list-disc"
            >
              <Markdown skipHtml disallowedElements={["img"]}>
                {answer.text}
              </Markdown>
            </div>
            <p className="flex items-center gap-1.5 px-4 pb-3 text-xs text-muted-foreground">
              <Clock3 size={13} aria-hidden />
              {formatUsage(answer.usage)}
            </p>
            <details className="group border-t border-solid border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium hover:bg-muted">
                <span>
                  Judge breakdown{" "}
                  <span className="ml-1 text-xs text-muted-foreground">
                    ({answer.judgments.length}/{answer.expectedJudges})
                  </span>
                </span>
                <ChevronDown
                  size={16}
                  className="group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <div className="space-y-4 px-4 pb-4">
                {answer.scores && (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    {Object.entries(answer.scores).map(([key, score]) => (
                      <div key={key} className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">
                          {dimensionNames[key as keyof typeof dimensionNames]}
                        </dt>
                        <dd className="font-medium tabular-nums">
                          {score.toFixed(2)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {answer.agreement !== null && (
                  <p className="text-xs text-muted-foreground">
                    {Math.round(answer.agreement * 100)}% judge agreement ·{" "}
                    {Math.round((answer.confidence ?? 0) * 100)}% reported
                    confidence
                  </p>
                )}
                {!qualified && (
                  <p className="text-xs text-muted-foreground">
                    At least two judges are needed to rank this answer.
                  </p>
                )}
                {answer.judgments.map((judgment) => (
                  <details
                    key={judgment.provider}
                    className="rounded-lg border border-solid border-border p-3"
                  >
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold">
                      <ProviderMark provider={judgment.provider} size={14} />
                      {providerNames[judgment.provider]} · {judgment.model}
                    </summary>
                    <dl className="mt-2 space-y-2 text-xs">
                      {Object.entries(judgment.dimensions).map(
                        ([key, vote]) => (
                          <div key={key}>
                            <dt className="font-semibold">
                              {
                                dimensionNames[
                                  key as keyof typeof dimensionNames
                                ]
                              }{" "}
                              · {vote.score} / 5
                            </dt>
                            <dd className="mt-0.5 text-muted-foreground">
                              {vote.rationale}
                            </dd>
                          </div>
                        ),
                      )}
                    </dl>
                  </details>
                ))}
              </div>
            </details>
          </>
        )}
      </div>
    </details>
  );
}
