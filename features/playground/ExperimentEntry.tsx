"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { categories, type Experiment } from "./registry";

const FormulaExperiment = dynamic(() => import("./experiments/formula/FormulaExperiment"), { ssr: false });
const TypographyExperiment = dynamic(() => import("./experiments/typography/TypographyExperiment"), { ssr: false });
const FluidExperiment = dynamic(() => import("./experiments/fluid/FluidExperiment"), { ssr: false });
const ParticleExperiment = dynamic(() => import("./experiments/particles/ParticleExperiment"), { ssr: false });
const AudioExperiment = dynamic(() => import("./experiments/audio/AudioExperiment"), { ssr: false });
const GravityExperiment = dynamic(() => import("./experiments/gravity/GravityExperiment"), { ssr: false });
const MaterialExperiment = dynamic(() => import("./experiments/material/MaterialExperiment"), { ssr: false });
const NeuralExperiment = dynamic(() => import("./experiments/neural/NeuralExperiment"), { ssr: false });
const modules: Partial<Record<string, typeof FormulaExperiment>> = { formula: FormulaExperiment, typography: TypographyExperiment, fluid: FluidExperiment, particles: ParticleExperiment, audio: AudioExperiment, gravity: GravityExperiment, shader: MaterialExperiment, neural: NeuralExperiment };

export default function ExperimentEntry({ experiment }: { experiment: Experiment }) {
  const { language } = useLanguage();
  const th = language === "th";
  const Module = modules[experiment.slug];
  const ready = experiment.status === "ready" && !!Module;
  return (
    <section className="min-w-0">
      <Link href="/playground" className="text-sm text-primary underline">{th ? "กลับไป Playground" : "Back to Playground"}</Link>
      <p className="mt-8 font-mono text-xs uppercase text-muted-foreground">EXP.{experiment.id} / {categories[experiment.category][language]}</p>
      <h1 className="mt-3 break-words font-display text-4xl font-bold sm:text-6xl">{experiment.title}</h1>
      <p className="mt-4 text-muted-foreground">{experiment.description[language]}</p>
      <div className="mt-8">
        {ready && Module ? <Module key={experiment.slug} /> : <>
          <p className="border border-border p-6 text-muted-foreground">{th ? "การทดลองนี้ยังไม่พร้อมใช้งาน" : "This experiment is not yet available."}</p>
          <Link href="/playground/engine-preview" className="mt-4 inline-flex text-sm text-primary underline">{th ? "ดูตัวอย่างระบบกลาง (ไม่ใช่การทดลองนี้)" : "View shared engine preview (not this experiment)"}</Link>
        </>}
      </div>
    </section>
  );
}
