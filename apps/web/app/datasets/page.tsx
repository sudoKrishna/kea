import type { Metadata } from "next";
import { DatasetReview } from "../../components/datasets/dataset-review";

export const metadata: Metadata = {
  title: "Dataset review · Kea",
  description: "Review real application traffic before adding examples to the golden dataset.",
};

export default function DatasetReviewPage({ searchParams }: { searchParams: { mode?: string } }) {
  return <DatasetReview key={searchParams.mode ?? "live"} sample={searchParams.mode === "sample"} />;
}
