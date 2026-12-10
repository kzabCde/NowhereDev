import type { Metadata } from "next";
import { siteConfig } from "@/data/siteConfig";
import PlaygroundIndex from "@/features/playground/PlaygroundIndex";

export const metadata: Metadata = {
  title: "Playground",
  description: "NOWHEREDEV experimental laboratory for interactive graphics, mathematics, audio, physics and AI.",
  alternates: { canonical: siteConfig.siteUrl ? `${siteConfig.siteUrl.replace(/\/$/, "")}/playground` : undefined },
};

export default function PlaygroundPage() {
  return <PlaygroundIndex />;
}
