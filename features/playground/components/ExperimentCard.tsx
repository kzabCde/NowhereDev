import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Language } from "@/components/providers/LanguageProvider";
import { categories, type Experiment } from "../registry";
import ExperimentArtwork from "./ExperimentArtwork";

export default function ExperimentCard({ experiment, language }: { experiment: Experiment; language: Language }) {
  const th = language === "th";
  const ready = experiment.status === "ready";
  return (
    <article className="group h-full border border-border bg-card transition-colors hover:border-foreground focus-within:border-primary">
      <Link href={`/playground/${experiment.slug}`} prefetch={false} className="flex h-full min-w-0 flex-col focus-visible:outline-offset-[-3px]">
        <div className="relative aspect-[16/10] overflow-hidden border-b border-border bg-[#101315] text-[#e8e8e5]">
          <div className="h-full w-full motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.035] motion-safe:group-focus-within:scale-[1.035]">
            <ExperimentArtwork slug={experiment.slug} />
          </div>
          <span className="absolute left-3 top-3 bg-[#101315] px-2 py-1 font-mono text-[10px] tracking-wider text-[#e8e8e5]">EXP.{experiment.id}</span>
          <span className="absolute bottom-3 right-3 bg-[#101315] px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[#e8e8e5]">{th ? "ภาพแนวคิด" : "Concept preview"}</span>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wide">
            <span className="text-muted-foreground">{categories[experiment.category][language]}</span>
            <span className={`inline-flex items-center gap-1.5 ${ready ? "text-success" : "text-muted-foreground"}`}>
              <span aria-hidden="true" className={`h-1.5 w-1.5 ${ready ? "bg-success" : "border border-muted-foreground"}`} />
              {ready ? (th ? "พร้อมเล่น" : "Playable") : (th ? "กำลังพัฒนา" : "In development")}
            </span>
          </div>
          <h3 className="mt-4 break-words font-display text-2xl font-semibold tracking-tight">{experiment.title}</h3>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{experiment.description[language]}</p>
          <div className="mt-6 flex min-h-11 items-center justify-between gap-2 border-t border-border pt-3 text-sm font-medium group-hover:text-primary group-focus-within:text-primary">
            <span>{ready ? (th ? "เริ่มทดลอง" : "Launch experiment") : (th ? "ดูแนวคิด" : "View concept")}</span>
            <ArrowUpRight size={19} aria-hidden="true" className="shrink-0 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
          </div>
        </div>
      </Link>
    </article>
  );
}
