import { Dashboard } from "../../components/dashboard/dashboard";

export default function WorkspacePage({ searchParams }: { searchParams: { mode?: string } }) {
  const sample = searchParams.mode === "sample";
  return <Dashboard key={sample ? "sample" : "live"} sample={sample} />;
}
