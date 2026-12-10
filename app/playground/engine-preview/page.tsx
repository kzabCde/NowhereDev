import type { Metadata } from "next";
import EnginePreview from "@/features/playground/EnginePreview";

export const metadata: Metadata = { title: "Playground engine preview", robots: { index: false, follow: true } };

export default function EnginePreviewPage() { return <EnginePreview />; }
