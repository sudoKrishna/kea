import { ControlPanel } from "../../../components/control/control-panel";

export default function ControlPage({ params }: { params: { section: string } }) {
  return <ControlPanel section={params.section} />;
}
