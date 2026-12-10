"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentCard from "./components/ExperimentCard";
import { categories, experiments, filterExperiments, galleryCounts, galleryFilters, type GalleryFilter } from "./registry";

const counts = galleryCounts();
const readyCount = experiments.filter((item) => item.status === "ready").length;
const count = (value: number) => String(value).padStart(2, "0");

export default function PlaygroundIndex() {
  const { language } = useLanguage();
  const th = language === "th";
  const [filter, setFilter] = useState<GalleryFilter>("all");
  const visible = filterExperiments(filter);

  return (
    <div className="min-w-0">
      <header className="relative isolate overflow-hidden border-y border-border pb-8 pt-5 sm:pb-12">
        <div aria-hidden="true" className="technical-grid pointer-events-none absolute inset-0 -z-10 opacity-60" />
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          <span className="flex items-center gap-2"><span className="h-2 w-2 bg-primary" /> NOWHEREDEV / R&amp;D</span>
          <span>{th ? "ชุดการทดลอง" : "EXPERIMENT INDEX"} / 001–{count(experiments.length).padStart(3, "0")}</span>
        </div>
        <div className="mt-12 grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
          <div className="min-w-0 motion-safe:animate-fade-up">
            <h1 className="break-words font-display text-[clamp(2.5rem,9vw,8rem)] font-bold leading-[0.95] tracking-[-0.055em]">Playground<span className="text-primary">.</span></h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {th ? "พื้นที่ทดลองที่เชื่อมโค้ด การออกแบบ คณิตศาสตร์ และจินตนาการ ผ่านประสบการณ์ที่ลงมือเล่นได้จริง" : "Experiments at the intersection of code, design, mathematics and imagination. Built to be explored, not just observed."}
            </p>
          </div>
          <div className="grid grid-cols-2 divide-x divide-border border border-border bg-background">
            <div className="p-4"><p className="font-display text-4xl tabular-nums">{count(experiments.length)}</p><p className="mt-2 font-mono text-[10px] uppercase text-muted-foreground">{th ? "การทดลองทั้งหมด" : "Experiments"}</p></div>
            <div className="p-4"><p className="font-display text-4xl tabular-nums">{count(readyCount)}</p><p className="mt-2 font-mono text-[10px] uppercase text-muted-foreground">{th ? "พร้อมให้เล่น" : "Playable now"}</p></div>
          </div>
        </div>
        <a href="#experiment-index" className="mt-8 inline-flex min-h-11 items-center gap-2 border border-border bg-background px-4 font-mono text-xs uppercase tracking-wide transition-colors hover:border-primary hover:text-primary">
          {th ? "สำรวจการทดลอง" : "Explore the index"} <ArrowDownRight size={16} aria-hidden="true" />
        </a>
      </header>

      <section id="experiment-index" aria-labelledby="experiment-heading" className="mt-12 scroll-mt-28 sm:mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">01 / INDEX</p>
            <h2 id="experiment-heading" className="mt-2 font-display text-3xl font-semibold">{th ? "สำรวจตามหมวดหมู่" : "Explore by discipline"}</h2>
          </div>
          <p role="status" aria-live="polite" aria-atomic="true" className="font-mono text-xs text-muted-foreground">{th ? "แสดง" : "Showing"} {count(visible.length)} / {count(experiments.length)}</p>
        </div>
        <div role="group" aria-label={th ? "กรองหมวดหมู่การทดลอง" : "Filter experiments by category"} className="mt-6 flex flex-wrap gap-2 border-y border-border py-4">
          {galleryFilters.map((item) => (
            <button key={item} type="button" aria-pressed={item === filter} onClick={() => setFilter(item)}
              className={`inline-flex min-h-11 items-center gap-2 border px-3 text-sm transition-colors ${filter === item ? "border-foreground bg-foreground text-background" : "border-border bg-background text-muted-foreground hover:border-primary hover:text-foreground"}`}>
              {item === "all" ? (th ? "ทั้งหมด" : "All") : categories[item][language]}
              <span aria-hidden="true" className="font-mono text-[10px] opacity-75">{count(counts[item])}</span>
            </button>
          ))}
        </div>
        {visible.length ? (
          <ul key={filter} className="mt-6 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((item, index) => (
              <li key={item.slug} className="min-w-0 motion-safe:animate-fade-up" style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}>
                <ExperimentCard experiment={item} language={language} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-6 border border-border p-8 text-muted-foreground">
            <p>{th ? "ยังไม่มีการทดลองในหมวดหมู่นี้" : "No experiments in this category yet."}</p>
            <button type="button" onClick={() => setFilter("all")} className="mt-3 min-h-11 text-primary underline">{th ? "แสดงทั้งหมด" : "Show all"}</button>
          </div>
        )}
      </section>
      <aside className="mt-12 flex flex-wrap items-start justify-between gap-5 border-t border-border pt-6 text-sm text-muted-foreground">
        <p className="max-w-xl leading-relaxed">{th ? "ภาพตัวอย่างเป็นงานออกแบบแนวคิด รายการที่ยังพัฒนาอยู่เปิดดูรายละเอียดได้ แต่ยังไม่สามารถเล่นได้" : "Preview artwork represents each concept. Experiments marked in development can be explored as concepts, but are not playable yet."}</p>
        <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wide"><ArrowUpRight size={14} aria-hidden="true" /> {th ? "สร้างเพื่อความอยากรู้" : "Built for curiosity"}</span>
      </aside>
    </div>
  );
}
