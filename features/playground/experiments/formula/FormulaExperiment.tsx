"use client";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { formulaSchema } from "./model";
import { formulaRenderer } from "./renderer";

export default function FormulaExperiment() {
  const { language } = useLanguage();
  return <>
    <ExperimentShell slug="formula" schema={formulaSchema} factory={formulaRenderer} />
    <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">{language === "th" ? "เลือกสมการ Lissajous, Rose, Spirograph หรือ Harmonic ปรับความถี่และเฟสเพื่อเปลี่ยนรูปทรงจริง กดเล่นเพื่อเคลื่อนเฟส หรือหยุดเพื่อสำรวจรูปทรงคงที่" : "Choose Lissajous, Rose, Spirograph or Harmonic curves. Frequency and phase modify the actual equations. Play to animate phase, or pause to inspect a static form."}</p>
  </>;
}
