import { ControlPanel } from "../../../components/control/control-panel";

export default function ControlPage({ params, searchParams }: { params: { section: string }; searchParams: { mode?: string } }) {
  return <ControlPanel key={`${params.section}:${searchParams.mode}`} sample={searchParams.mode === "sample"} section={params.section} />;
}
