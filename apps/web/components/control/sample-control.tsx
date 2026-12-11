import Link from "next/link";
import { Card } from "../ui/primitives";

const examples = {
  evaluators: {
    title: "Order lookup recovery check",
    context: "Checks whether an answer tells the user how to recover after an order lookup times out.",
    fields: [["Required phrase", "try again"], ["Output limit", "500 characters"], ["Example outcome", "Pass · The answer asks the user to try again."]],
  },
  reviews: {
    title: "Order tracking answer",
    context: "A reviewer confirmed the instructions, but scored them less helpful because they omit where to find Orders.",
    fields: [["Judge score", "4.5 / 5"], ["Human score", "4.0 / 5"], ["Absolute difference", "0.5 points"]],
  },
  experiments: {
    title: "Order assistant · v1 vs. v2",
    context: "Both versions answered the same 12 golden cases.",
    fields: [["Average quality", "3.8 → 4.4 / 5"], ["Average model latency", "530 → 420 ms"], ["Average model cost", "$0.0032 → $0.0028"]],
  },
  autopilot: {
    title: "Order assistant sampling policy",
    context: "Sample new traffic, review promising examples, then approve suggested evaluator rules.",
    fields: [["Sampling rate", "25%"], ["Daily candidate limit", "30"], ["Retention", "14 days"], ["Email and phone redaction", "Enabled"]],
  },
} as const;

export function SampleControl({ section }: { section: keyof typeof examples }) {
  const { title, context, fields } = examples[section];
  return (
    <Card className="mb-5 space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground">Sample data</p>
        <Link href="/settings/api-keys" className="text-sm underline">Set up reviewer access</Link>
      </div>
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{context}</p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {fields.map(([label, value]) => (
          <div key={label} className="rounded-lg bg-muted p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
