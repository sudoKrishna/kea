import type { Metadata } from "next";
import { BenchmarkChat } from "../../components/benchmark/benchmark-chat";

export const metadata: Metadata = {
  title: "Model benchmark · Kea",
  description:
    "Compare answers and independent judge scores across Kea's models.",
};

export default function BenchmarkPage({
  searchParams,
}: {
  searchParams: { prompt?: string | string[] };
}) {
  const prompt = typeof searchParams.prompt === "string" ? searchParams.prompt : "";
  return <BenchmarkChat initialPrompt={prompt} />;
}
