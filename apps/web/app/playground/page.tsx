import type { Metadata } from "next";
import { AppPlayground } from "../../components/playground/app-playground";

export const metadata: Metadata = {
  title: "AI app playground · Kea",
  description: "Chat with a live demo app and watch real traffic flow through Kea.",
};

export default function PlaygroundPage() {
  return <AppPlayground />;
}
