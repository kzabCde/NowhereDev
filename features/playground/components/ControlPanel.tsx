"use client";

import { useId } from "react";
import type { Language } from "@/components/providers/LanguageProvider";
import type { Parameter, Values } from "../core/parameters";

export default function ControlPanel({ schema, values, onChange, language }: {
  schema: readonly Parameter[]; values: Values; onChange: (field: Parameter, value: unknown) => void; language: Language;
}) {
  const prefix = useId();
  const inputClass = "mt-2 w-full min-w-0 border border-border bg-background min-h-11 px-3 py-2 text-base sm:text-sm";
  return <fieldset className="min-w-0 space-y-4">
    <legend className="mb-4 font-mono text-xs uppercase tracking-widest text-muted-foreground">{language === "th" ? "ตัวควบคุม" : "Parameters"}</legend>
    {schema.map((field) => {
      const id = prefix + field.id;
      return <div key={field.id} className="min-w-0">
        <label htmlFor={id} className="flex items-center justify-between gap-2 text-sm font-medium">
          <span>{field.label[language]}</span>
          {field.kind === "range" && <span aria-hidden="true" className="font-mono text-xs tabular-nums text-muted-foreground">{String(values[field.id])}</span>}
        </label>
        {field.kind === "range" && <input id={id} type="range" className="mt-2 h-11 w-full accent-primary" min={field.min} max={field.max} step={field.step} value={Number(values[field.id])} onChange={(e) => onChange(field, e.currentTarget.valueAsNumber)} />}
        {field.kind === "toggle" && <input id={id} type="checkbox" className="mt-2 h-7 w-7 accent-primary" checked={values[field.id] === true} onChange={(e) => onChange(field, e.currentTarget.checked)} />}
        {field.kind === "select" && <select id={id} className={inputClass} value={String(values[field.id])} onChange={(e) => onChange(field, e.currentTarget.value)}>{field.options.map((option) => <option key={option.value} value={option.value}>{option.label[language]}</option>)}</select>}
        {field.kind === "text" && <input id={id} type="text" className={inputClass} maxLength={field.maxLength} value={String(values[field.id])} onChange={(e) => onChange(field, e.currentTarget.value)} />}
      </div>;
    })}
  </fieldset>;
}
