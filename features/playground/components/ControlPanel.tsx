"use client";

import { useId } from "react";
import type { Language } from "@/components/providers/LanguageProvider";
import { hexToRgb, rgbToHex } from "../core/colors";
import type { Parameter, Values } from "../core/parameters";

export default function ControlPanel({ schema, values, onChange, language, grouped=false }: {
  schema: readonly Parameter[]; values: Values; onChange: (field: Parameter, value: unknown) => void; language: Language; grouped?: boolean | "particles";
}) {
  const prefix = useId();
  const inputClass = "mt-2 w-full min-w-0 border border-border bg-background min-h-11 px-3 py-2 text-base sm:text-sm";
  const renderFields=(fields:readonly Parameter[])=>fields.map((field) => {
      if (field.kind === "color" && values.palette !== "custom") return null;
      const id = prefix + field.id;
      // Keep the native checkbox and its entire touch target in one stable label.
      if(field.kind === "toggle")return <label key={field.id} htmlFor={id} className="flex min-h-11 min-w-0 cursor-pointer touch-manipulation items-center justify-between gap-3 py-2 text-sm font-medium">
        <span className="min-w-0 break-words">{field.label[language]}</span>
        <input id={id} type="checkbox" className="h-7 w-7 shrink-0 cursor-pointer accent-primary" checked={values[field.id] === true} onChange={(e)=>onChange(field,e.currentTarget.checked)}/>
      </label>;
      return <div key={field.id} className="min-w-0">
        <label htmlFor={id} className="flex items-center justify-between gap-2 text-sm font-medium">
          <span>{field.label[language]}</span>
          {field.kind === "range" && <span aria-hidden="true" className="font-mono text-xs tabular-nums text-muted-foreground">{String(values[field.id])}</span>}
        </label>
        {field.kind === "range" && <input id={id} type="range" className="mt-2 h-11 w-full accent-primary" min={field.min} max={field.max} step={field.step} value={Number(values[field.id])} onChange={(e) => onChange(field, e.currentTarget.valueAsNumber)} />}
        {field.kind === "select" && <select id={id} className={inputClass} value={String(values[field.id])} onChange={(e) => onChange(field, e.currentTarget.value)}>{field.options.map((option) => <option key={option.value} value={option.value}>{option.label[language]}</option>)}</select>}
        {field.kind === "color" && <div className="mt-2 space-y-2">
          <div className="flex items-center gap-3">
            <input id={id} type="color" className="h-11 w-16 cursor-pointer border border-border bg-background" value={String(values[field.id])} onChange={e=>onChange(field,e.currentTarget.value)}/>
            <span className="font-mono text-xs tabular-nums">{String(values[field.id]).toUpperCase()}</span>
          </div>
          {(["R","G","B"] as const).map((channel,index)=>{
            const rgb=hexToRgb(String(values[field.id]));
            return <label key={channel} className="grid grid-cols-[1rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs">
              <span>{channel}</span>
              <input aria-label={field.label[language]+" "+channel} type="range" min={0} max={255} step={1} value={rgb[index]} className="h-9 w-full accent-primary" onChange={e=>{rgb[index]=e.currentTarget.valueAsNumber;onChange(field,rgbToHex(rgb));}}/>
              <span aria-hidden="true" className="text-right font-mono tabular-nums">{rgb[index]}</span>
            </label>;
          })}
        </div>}
        {field.kind === "text" && <input id={id} type="text" className={inputClass} maxLength={field.maxLength} value={String(values[field.id])} onChange={(e) => onChange(field, e.currentTarget.value)} />}
      </div>;
    });
  const groups=grouped==="particles"?[
    {label:{en:"Formation & population",th:"รูปทรงและจำนวน"},ids:"shape dimension count spring damping speed"},
    {label:{en:"Camera",th:"กล้อง"},ids:"navigationMode cameraProjection cameraYaw cameraPitch cameraZoom cameraPanX cameraPanY autoOrbit orbitSpeed depthAttenuation"},
    {label:{en:"Interaction tools",th:"เครื่องมือโต้ตอบ"},ids:"interactionTool toolDepth brushAmount mode force radius forceFalloff forceAzimuth forceElevation centralGravity showForcePoints"},
    {label:{en:"Rendering & RGB",th:"การแสดงผลและ RGB"},ids:"renderBackend renderQuality size trail palette colorPrimary colorSecondary colorBackground"}
  ]:[
    {label:{en:"Tools",th:"เครื่องมือ"},ids:"tool toolRadius toolStrength wallThickness"},
    {label:{en:"World",th:"โลก"},ids:"boundary worldOrientation gravityDirection wind obstacles gravity restitution friction drag centralAttraction"},
    {label:{en:"Objects",th:"วัตถุ"},ids:"radius limit shape randomSize density rotation spin shapeInheritance"},
    {label:{en:"Multiplication",th:"การเพิ่มจำนวน"},ids:"fragmentation multiply spawnTrigger spawnAmount spawnChance collisionCooldown minimumImpact generationLimit childScale childSpeed"},
    {label:{en:"Visuals & RGB",th:"ภาพและ RGB"},ids:"renderQuality showHud visualStyle colorBehavior strokeWidth bodyOpacity glowStrength showTrails trailLength showGrid vectors palette colorPrimary colorSecondary colorBackground"}
  ];
  const used=new Set(groups.flatMap(g=>g.ids.split(" ")));
  return <fieldset className="min-w-0 space-y-4">
    <legend className="mb-4 font-mono text-xs uppercase tracking-widest text-muted-foreground">{language==="th"?"ตัวควบคุม":"Parameters"}</legend>
    {grouped?<>{groups.map(g=><details key={g.label.en} open className="border border-border p-2">
      <summary className="cursor-pointer min-h-11 py-2 text-sm font-medium">{g.label[language]}</summary>
      <div className="space-y-4">{renderFields(schema.filter(f=>g.ids.split(" ").includes(f.id)))}</div>
    </details>)}{renderFields(schema.filter(f=>!used.has(f.id)))}</>:renderFields(schema)}
  </fieldset>;
}
