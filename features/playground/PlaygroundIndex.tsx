"use client";

import Link from "next/link";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { categories, experiments } from "./registry";

export default function PlaygroundIndex() {
  const { language } = useLanguage();
  const th = language === "th";
  return (
    <section>
      <p className="font-mono text-xs uppercase tracking-widest text-primary">NOWHEREDEV / R&D</p>
      <h1 className="mt-4 font-display text-4xl font-bold sm:text-6xl">Playground.</h1>
      <p className="mt-4 max-w-2xl text-muted-foreground">{th ? "พื้นที่ทดลองโค้ด การออกแบบ และวิทยาศาสตร์" : "A space for experiments in code, design and science."}</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {experiments.map((item) => (
          <article key={item.slug} className="border border-border bg-card p-5">
            <p className="font-mono text-xs text-muted-foreground">EXP.{item.id} / {categories[item.category][language]}</p>
            <h2 className="mt-3 font-display text-xl font-semibold">{item.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{item.description[language]}</p>
            {item.status === "ready" ? (
              <Link className="mt-5 inline-flex text-sm text-primary underline" href={`/playground/${item.slug}`}>{th ? "เริ่มทดลอง" : "Open experiment"}</Link>
            ) : (
              <p className="mt-5 font-mono text-xs text-muted-foreground">{th ? "อยู่ในแผนพัฒนา" : "Planned"}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
