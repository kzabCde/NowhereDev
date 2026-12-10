"use client";

import Link from "next/link";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { categories, type Experiment } from "./registry";

export default function ExperimentEntry({ experiment }: { experiment: Experiment }) {
  const { language } = useLanguage();
  return (
    <section>
      <Link href="/playground" className="text-sm text-primary underline">{language === "th" ? "กลับไป Playground" : "Back to Playground"}</Link>
      <p className="mt-8 font-mono text-xs uppercase text-muted-foreground">EXP.{experiment.id} / {categories[experiment.category][language]}</p>
      <h1 className="mt-3 font-display text-4xl font-bold sm:text-6xl">{experiment.title}</h1>
      <p className="mt-4 text-muted-foreground">{experiment.description[language]}</p>
      <p className="mt-10 border border-border p-6 text-muted-foreground">{language === "th" ? "การทดลองนี้ยังไม่พร้อมใช้งาน" : "This experiment is not yet available."}</p>
      <Link href="/playground/engine-preview" className="mt-4 inline-flex text-sm text-primary underline">{language === "th" ? "ดูตัวอย่างระบบกลาง (ไม่ใช่การทดลองนี้)" : "View shared engine preview (not this experiment)"}</Link>
    </section>
  );
}
