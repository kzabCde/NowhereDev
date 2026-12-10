import type { Parameter } from "../../core/parameters";
const option = (value: string, en: string, th: string) => ({ value, label: { en, th } });
export const typographySchema: readonly Parameter[] = [
  { id: "text", kind: "text", label: { en: "Your text", th: "ข้อความของคุณ" }, initial: "NOWHERE.", maxLength: 80 },
  { id: "pattern", kind: "select", label: { en: "Motion pattern", th: "รูปแบบการเคลื่อนไหว" }, initial: "wave", options: [option("wave", "Wave", "คลื่น"), option("stack", "Stack", "ซ้อนชั้น"), option("orbit", "Orbit", "วงโคจร"), option("stretch", "Stretch", "ยืดหด")] },
  { id: "font", kind: "select", label: { en: "Typeface", th: "แบบอักษร" }, initial: "sans", options: [option("sans", "Sans", "แซนส์"), option("serif", "Serif", "เซอริฟ"), option("mono", "Monospace", "โมโนสเปซ")] },
  { id: "weight", kind: "select", label: { en: "Weight", th: "น้ำหนักตัวอักษร" }, initial: "700", options: [option("400", "Regular", "ปกติ"), option("700", "Bold", "หนา"), option("900", "Heavy", "หนาพิเศษ")] },
  { id: "size", kind: "range", label: { en: "Font scale", th: "ขนาดตัวอักษร" }, min: 0.2, max: 1, step: 0.05, initial: 0.75 },
  { id: "copies", kind: "range", label: { en: "Copies", th: "จำนวนชั้น" }, min: 1, max: 12, step: 1, initial: 5 },
  { id: "spacing", kind: "range", label: { en: "Layer spacing", th: "ระยะห่างระหว่างชั้น" }, min: 0.1, max: 1, step: 0.05, initial: 0.5 },
  { id: "strength", kind: "range", label: { en: "Motion strength", th: "ความแรงการเคลื่อนไหว" }, min: 0, max: 1, step: 0.05, initial: 0.4 },
  { id: "speed", kind: "range", label: { en: "Motion speed", th: "ความเร็ว" }, min: 0, max: 2, step: 0.1, initial: 0.7 },
  { id: "outline", kind: "toggle", label: { en: "Outline layers", th: "ตัวอักษรเส้นขอบ" }, initial: true },
  { id: "invert", kind: "toggle", label: { en: "Invert colors", th: "กลับสี" }, initial: false },
];
export type MotionPattern = "wave" | "stack" | "orbit" | "stretch";
export function layerTransform(pattern: MotionPattern, index: number, copies: number, time: number, spacing: number, strength: number) {
  const center = copies === 1 ? 0 : index / (copies - 1) - 0.5;
  const phase = time * 2 + index * 0.65;
  const spread = copies === 1 ? 0 : spacing;
  switch (pattern) {
    case "wave": return { x: 0.1 * strength * Math.sin(phase), y: center * spread * 0.78, angle: 0.10 * strength * Math.sin(phase), sx: 1, sy: 1 };
    case "stack": return { x: center * spread * 0.24 + 0.035 * strength * Math.sin(phase), y: center * spread * 0.72, angle: 0, sx: 1, sy: 1 };
    case "orbit": {
      const a = time + index / copies * Math.PI * 2;
      const r = spread * 0.32;
      return { x: r * Math.cos(a), y: r * Math.sin(a), angle: Math.sin(a) * strength * 0.25, sx: 1, sy: 1 };
    }
    case "stretch": return { x: 0, y: center * spread * 0.75, angle: 0, sx: 1 + strength * 0.35 * Math.sin(phase), sy: 1 - strength * 0.25 * Math.sin(phase) };
  }
}
