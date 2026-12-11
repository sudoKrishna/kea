import { notFound } from "next/navigation";
import { ObservabilityPanel } from "../../../components/dashboard/observability-panel";
import { observabilitySections, type ObservabilitySection } from "../../../lib/observability";

export default function ObservabilityPage({ params, searchParams }: { params: { section: string }; searchParams: { mode?: string; event?: string } }) {
  if (!Object.hasOwn(observabilitySections, params.section)) notFound();
  return <ObservabilityPanel key={`${params.section}:${searchParams.mode}:${searchParams.event}`} sample={searchParams.mode === "sample"} initialEvent={typeof searchParams.event === "string" ? searchParams.event : undefined} section={params.section as ObservabilitySection} />;
}
