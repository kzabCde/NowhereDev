"use client";

import Link from "next/link";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "./components/ExperimentShell";
import { paletteFor, blend } from "./core/colors";
import type { Parameter } from "./core/parameters";
import type { RendererFactory } from "./core/runtime";

const schema: readonly Parameter[] = [
  { id: "count", kind: "range", label: { en: "Elements", th: "จำนวนวัตถุ" }, min: 1, max: 12, step: 1, initial: 5 },
  { id: "speed", kind: "range", label: { en: "Speed", th: "ความเร็ว" }, min: 0, max: 2, step: 0.1, initial: 1 },
  { id: "shape", kind: "select", label: { en: "Shape", th: "รูปทรง" }, initial: "circle", options: [{ value: "circle", label: { en: "Circle", th: "วงกลม" } }, { value: "square", label: { en: "Square", th: "สี่เหลี่ยม" } }] },
  { id: "grid", kind: "toggle", label: { en: "Grid", th: "เส้นตาราง" }, initial: true },
  { id: "caption", kind: "text", label: { en: "Caption", th: "ข้อความ" }, initial: "ENGINE / 003", maxLength: 40 },
];
const factory: RendererFactory = (canvas) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  return {
    draw({ width, height, pixelRatio, elapsed, values }) {
      const colors = paletteFor("engine-preview", values);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.fillStyle = colors.background; ctx.fillRect(0, 0, width, height);
      if (values.grid) {
        ctx.strokeStyle = colors.custom ? blend(colors.background, colors.secondary, 0.16) : "#272a2d"; ctx.lineWidth = 1; ctx.beginPath();
        for (let x = 0; x < width; x += 32) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
        for (let y = 0; y < height; y += 32) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
        ctx.stroke();
      }
      const count = Number(values.count);
      const radius = Math.min(width, height) * 0.25;
      ctx.strokeStyle = colors.primary; ctx.lineWidth = 1.5;
      for (let i = 0; i < count; i++) {
        const angle = i / count * Math.PI * 2 + elapsed * Number(values.speed);
        const x = width / 2 + Math.cos(angle) * radius;
        const y = height / 2 + Math.sin(angle) * radius;
        if (values.shape === "square") ctx.strokeRect(x - 12, y - 12, 24, 24);
        else { ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.fillStyle = colors.secondary; ctx.font = "12px monospace";
      ctx.fillText(String(values.caption), 16, height - 20, Math.max(1, width - 32));
    },
    dispose() { /* no external resources in the infrastructure preview */ },
  };
};

export default function EnginePreview() {
  const { language } = useLanguage();
  const th = language === "th";
  return <section className="min-w-0">
    <Link href="/playground" className="text-sm text-primary underline">{th ? "กลับไป Playground" : "Back to Playground"}</Link>
    <p className="mt-6 font-mono text-xs text-muted-foreground">M03 / ENGINE PREVIEW</p>
    <h1 className="mt-3 font-display text-4xl font-bold">{th ? "ทดสอบระบบกลาง" : "Engine preview"}</h1>
    <p className="mb-6 mt-3 text-muted-foreground">{th ? "ตัวอย่างทดสอบ Canvas, การควบคุม และค่าตั้งต้น ไม่ใช่หนึ่งใน 8 การทดลองหลัก" : "Infrastructure demo for the canvas, controls and presets. Not one of the eight planned experiments."}</p>
    <ExperimentShell slug="engine-preview" schema={schema} factory={factory} />
  </section>;
}
