import type { Metadata } from "next";
import { ApiKeysPanel } from "../../../components/settings/api-keys-panel";

export const metadata: Metadata = {
  title: "API keys · Kea",
  description: "Generate and manage Kea workspace API keys.",
};

export default function ApiKeysPage() {
  return <ApiKeysPanel />;
}
