"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLanguage, type LocalizedText } from "@/components/providers/LanguageProvider";
import { normalizeValue, normalizeValues, randomizeValues, type Parameter } from "../core/parameters";
import { MAX_PRESETS, parsePresets, presetKey, serializePresets, type Preset } from "../core/presets";
import { frameInterval, type RendererFactory } from "../core/runtime";
import ExportControls from "./ExportControls";
import { useExperimentCanvas } from "../core/useExperimentCanvas";
import ControlPanel from "./ControlPanel";

const button = "min-h-11 border border-border bg-background px-3 py-2 text-sm transition-colors hover:border-primary disabled:cursor-not-allowed disabled:opacity-50";

export default function ExperimentShell({ slug, schema, factory, interactive = false, toolbar, stepLabel, revision = 0, onReset }: { slug: string; schema: readonly Parameter[]; factory: RendererFactory; interactive?: boolean; toolbar?: ReactNode; stepLabel?: LocalizedText; revision?: number; onReset?: () => void }) {
  const { language } = useLanguage();
  const th = language === "th";
  const [values, setValues] = useState(() => normalizeValues(schema, null));
  const [playing, setPlaying] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<"saved" | "deleted" | "loaded" | "storage" | "fullscreen" | null>(null);
  const [full, setFull] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reduced, setReduced] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const fullButton = useRef<HTMLButtonElement>(null);
  const wasFull = useRef(false);
  const { canvasRef, error, interact, stepOnce } = useExperimentCanvas(factory, values, playing, resetToken, frameInterval(slug), revision);

  useEffect(() => {
    try { setPresets(parsePresets(localStorage.getItem(presetKey(slug)), schema)); }
    catch { setMessage("storage"); }
    setLoaded(true);
  }, [slug, schema]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const sync = () => {
      const active = document.fullscreenElement === root.current;
      setFull(active);
      if (wasFull.current && !active) fullButton.current?.focus();
      wasFull.current = active;
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const node = root.current;
    if (!node) { document.body.style.overflow = previous; return; }
    const siblings: {element: HTMLElement; inert: boolean}[] = [];
    for (let child: HTMLElement | null = node; child && child !== document.body; child = child.parentElement) {
      for (const sibling of Array.from(child.parentElement?.children ?? [])) {
        if (sibling !== child && sibling instanceof HTMLElement && !["SCRIPT","STYLE","LINK"].includes(sibling.tagName)) {
          siblings.push({element:sibling,inert:sibling.inert}); sibling.inert = true;
        }
      }
    }
    fullButton.current?.focus();
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setExpanded(false); return; }
      if (event.key !== "Tab") return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex='0']")).filter(el=>el.getClientRects().length>0);
      const first=controls[0],last=controls[controls.length-1];
      if (!first || !last) { event.preventDefault(); return; }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = previous;
      siblings.forEach(({element,inert})=>{element.inert=inert;});
      window.removeEventListener("keydown", escape);
      fullButton.current?.focus();
    };
  }, [expanded]);

  async function toggleFullscreen() {
    if (expanded) { setExpanded(false); return; }
    try {
      if (document.fullscreenElement === root.current) { await document.exitFullscreen(); return; }
      if (root.current?.requestFullscreen && document.fullscreenEnabled) { await root.current.requestFullscreen(); return; }
    } catch { setMessage("fullscreen"); }
    setExpanded(true);
  }
  function persist(next: Preset[], action: "saved" | "deleted") {
    try { localStorage.setItem(presetKey(slug), serializePresets(next)); setPresets(next); setMessage(action); }
    catch { setMessage("storage"); }
  }
  function save() {
    if (!loaded || !name.trim() || presets.length >= MAX_PRESETS) return;
    persist([...presets, { id: globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2), name: name.trim().slice(0, 60), values: normalizeValues(schema, values) }], "saved");
    setName("");
  }
  const messages = {
    saved: th ? "บันทึกค่าตั้งต้นแล้ว" : "Preset saved.",
    deleted: th ? "ลบค่าตั้งต้นแล้ว" : "Preset deleted.",
    loaded: th ? "โหลดค่าตั้งต้นแล้ว" : "Preset loaded.",
    storage: th ? "ไม่สามารถเข้าถึงพื้นที่จัดเก็บในเครื่องได้" : "Local storage is unavailable.",
    fullscreen: th ? "ใช้โหมดขยายหน้าต่างแทน Fullscreen" : "Using expanded workspace instead of native fullscreen.",
  };

  return (
    <div ref={root} data-testid="experiment-workspace" role={expanded ? "dialog" : undefined} aria-modal={expanded ? true : undefined} aria-label={expanded ? (th ? "พื้นที่ทดลองเต็มจอ" : "Expanded experiment workspace") : undefined} className={`border border-border bg-background ${expanded ? "fixed inset-0 z-[100] overflow-y-auto p-3 sm:p-6" : ""} ${full ? "overflow-y-auto p-3 sm:p-6" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <button className={button} type="button" aria-pressed={playing && !reduced} disabled={reduced || error} onClick={() => setPlaying((value) => !value)}>{playing && !reduced ? (th ? "หยุดชั่วคราว" : "Pause") : (th ? "เล่น" : "Play")}</button>
        <button className={button} type="button" onClick={() => { onReset?.(); setValues(normalizeValues(schema, null)); setPlaying(false); setResetToken((token) => token + 1); }}>{th ? "รีเซ็ต" : "Reset"}</button>
        <button className={button} type="button" onClick={() => setValues((current) => randomizeValues(schema, current))}>{th ? "สุ่มค่า" : "Randomize"}</button>
        <button ref={fullButton} className={button} type="button" aria-pressed={full || expanded} onClick={toggleFullscreen}>{full || expanded ? (th ? "ออกจากโหมดเต็มจอ" : "Exit fullscreen") : (th ? "เต็มจอ" : "Fullscreen")}</button>
        {interactive && <button className={button} type="button" disabled={error} onClick={() => interact.current()}>{th ? "โต้ตอบที่จุดกลาง" : "Interact at center"}</button>}
        {stepLabel && <button className={button} type="button" disabled={error} onClick={() => stepOnce.current()}>{stepLabel[language]}</button>}
        {reduced && <p className="text-xs text-muted-foreground">{th ? "เปิดโหมดลดการเคลื่อนไหว" : "Reduced motion is enabled."}</p>}
      </div>
      {toolbar && <div className="border-b border-border p-3">{toolbar}</div>}
      <div className="border-b border-border p-3"><ExportControls canvasRef={canvasRef} slug={slug} playing={playing&&!reduced} disabled={error} resetToken={resetToken}/></div>
      <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="relative min-w-0 bg-[#101315]">
          <canvas ref={canvasRef} aria-label={th ? "พื้นที่แสดงผลการทดลอง" : "Experiment rendering surface"} role="img" className={`block w-full ${interactive ? "touch-none cursor-crosshair" : ""} ${full || expanded ? "h-[clamp(14rem,50dvh,36rem)]" : "h-[clamp(15rem,55vw,34rem)]"}`} />
          {error && <div role="alert" className="absolute inset-0 grid place-content-center gap-3 bg-background p-6 text-center">
            <p>{th ? "ไม่สามารถแสดงผลได้" : "Renderer unavailable."}</p>
            <button type="button" className={button} onClick={() => setResetToken((token) => token + 1)}>{th ? "ลองใหม่" : "Retry"}</button>
          </div>}
        </div>
        <aside className="min-w-0 space-y-6 border-t border-border p-4 lg:border-l lg:border-t-0">
          <ControlPanel schema={schema} values={values} language={language} onChange={(field, raw) => setValues((current) => ({ ...current, [field.id]: normalizeValue(field, raw) }))} />
          <section className="space-y-3 border-t border-border pt-4">
            <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{th ? "ค่าตั้งต้นในเครื่อง" : "Local presets"} ({presets.length}/{MAX_PRESETS})</h2>
            <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); save(); }}>
              <input aria-label={th ? "ชื่อค่าตั้งต้น" : "Preset name"} placeholder={th ? "ชื่อค่าตั้งต้น" : "Preset name"} maxLength={60} value={name} onChange={(event) => setName(event.currentTarget.value)} className="min-h-11 min-w-0 flex-1 border border-border bg-background px-3 text-base sm:text-sm" />
              <button className={button} disabled={!loaded || !name.trim() || presets.length >= MAX_PRESETS}>{th ? "บันทึก" : "Save"}</button>
            </form>
            <ul className="space-y-2">
              {presets.map((preset) => <li key={preset.id} className="flex min-w-0 items-center gap-2">
                <button type="button" className={button + " min-w-0 flex-1 break-words text-left"} onClick={() => { setValues(normalizeValues(schema, preset.values)); setMessage("loaded"); }}>{preset.name}</button>
                <button type="button" className={button} aria-label={(th ? "ลบ " : "Delete ") + preset.name} onClick={() => persist(presets.filter((item) => item.id !== preset.id), "deleted")}>{th ? "ลบ" : "Delete"}</button>
              </li>)}
            </ul>
            <p role="status" aria-live="polite" className="text-xs text-muted-foreground">{message ? messages[message] : ""}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
