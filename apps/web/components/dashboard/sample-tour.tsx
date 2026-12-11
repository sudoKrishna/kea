import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card } from "../ui/primitives";

const stops = [
  { href: "/workspace/logs?mode=sample&event=sample-event-31", title: "Inspect an order lookup timeout", text: "Open the failed event. Info shows the error, I/O shows what the user asked and what the assistant returned, and Trace shows related calls." },
  { href: "/workspace/patterns?mode=sample", title: "Check whether it keeps happening", text: "Look for Tool timeout to see how often the issue appears in the sample and which related patterns are present." },
  { href: "/datasets?mode=sample", title: "Turn a real example into a test case", text: "Find the order tracking candidate. Write an answer that explains how to recover from the timeout, then approve it to practice creating a golden case." },
  { href: "/control/evaluators?mode=sample", title: "See how one rule checks future answers", text: "See how a rule checks whether the answer tells the customer what to do after a timeout. The tool can fail even when the assistant handles that failure well." },
  { href: "/control/reviews?mode=sample", title: "Check whether the judge agrees with people", text: "Compare a judge score with a human score and see where their assessments differ." },
  { href: "/control/experiments?mode=sample", title: "Compare before and after", text: "See how two assistant versions perform on the same cases across quality, latency, and cost." },
  { href: "/control/autopilot?mode=sample", title: "Keep the dataset current", text: "See a traffic policy with sampling, retention, and redaction settings for the order assistant." },
];

export function SampleTour({ sample }: { sample: boolean }) {
  return (
    <section className="mx-auto mb-8 w-full max-w-[1280px] lg:w-[84%]" aria-labelledby="sample-tour-heading">
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="sample-tour-heading" className="text-lg font-semibold">{sample ? "Sample workspace walkthrough" : "See how Kea works"}</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {sample
                ? "Follow fictional support traffic from a failed call to a reviewed test case and a version comparison."
                : "Explore a recorded failure, turn it into an evaluation, and see how to tell whether the next version improves."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {sample ? (
              <Link href="/workspace" className="rounded-lg border border-solid border-border px-3 py-2 text-sm">Back to live workspace</Link>
            ) : (
              <Link href="/workspace?mode=sample" className="inline-flex items-center gap-2 rounded-lg border border-solid border-[color:var(--blue-border)] bg-primary px-3 py-2 text-sm font-medium text-white">
                Explore sample data <ArrowRight size={15} aria-hidden />
              </Link>
            )}
            <Link href="/workspace/integrations" className="rounded-lg border border-solid border-border px-3 py-2 text-sm">Connect your app</Link>
          </div>
        </div>
        {sample && (
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
            {stops.map(({ href, title, text }) => (
              <li key={href} className="pl-1">
                <Link href={href} className="font-medium underline underline-offset-4">{title}</Link>
                <p className="text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </section>
  );
}
