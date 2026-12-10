import type { Parameter, Values } from "../../core/parameters";
const option = (value: string, en: string, th: string) => ({ value, label: { en, th } });
export const formulaSchema: readonly Parameter[] = [
  { id: "curve", kind: "select", label: { en: "Curve family", th: "ชนิดเส้นโค้ง" }, initial: "lissajous", options: [option("lissajous", "Lissajous", "ลิสซาจู"), option("rose", "Rose curve", "เส้นโค้งกุหลาบ"), option("spirograph", "Spirograph", "สไปโรกราฟ"), option("harmonic", "Harmonic parametric", "พาราเมตริกฮาร์มอนิก")] },
  { id: "a", kind: "range", label: { en: "Frequency A", th: "ความถี่ A" }, min: 1, max: 12, step: 1, initial: 3 },
  { id: "b", kind: "range", label: { en: "Frequency B", th: "ความถี่ B" }, min: 1, max: 12, step: 1, initial: 5 },
  { id: "phase", kind: "range", label: { en: "Phase (degrees)", th: "เฟส (องศา)" }, min: 0, max: 360, step: 1, initial: 45 },
  { id: "amplitude", kind: "range", label: { en: "Amplitude", th: "แอมพลิจูด" }, min: 0.1, max: 1, step: 0.05, initial: 0.85 },
  { id: "layers", kind: "range", label: { en: "Layers", th: "จำนวนชั้น" }, min: 1, max: 16, step: 1, initial: 9 },
  { id: "line", kind: "range", label: { en: "Stroke width", th: "ความหนาเส้น" }, min: 0.5, max: 3, step: 0.25, initial: 1 },
  { id: "speed", kind: "range", label: { en: "Phase speed", th: "ความเร็วเฟส" }, min: 0, max: 2, step: 0.1, initial: 0.4 },
  { id: "palette", kind: "select", label: { en: "Palette", th: "ชุดสี" }, initial: "mono", options: [option("mono", "Monochrome", "ขาวดำ"), option("cyan", "Ice cyan", "ฟ้าไอซ์"), option("amber", "Amber", "อำพัน")] },
  { id: "grid", kind: "toggle", label: { en: "Grid", th: "เส้นตาราง" }, initial: true },
];
export type CurveFamily = "lissajous" | "rose" | "spirograph" | "harmonic";
export const TAU = 2 * Math.PI;
export function gcd(a: number, b: number): number { return b === 0 ? a : gcd(b, a % b); }
export function curvePeriod(family: CurveFamily, a: number, b: number): number {
  return family === "spirograph" ? TAU * b / gcd(a, b) : TAU;
}
export function curvePoint(family: CurveFamily, t: number, a: number, b: number, phase: number, amplitude: number): [number, number] {
  switch (family) {
    case "lissajous": return [amplitude * Math.sin(a * t + phase), amplitude * Math.sin(b * t)];
    case "rose": {
      const r = amplitude * Math.cos(a * t + phase);
      return [r * Math.cos(t + phase / b), r * Math.sin(t + phase / b)];
    }
    case "spirograph": {
      // Hypotrochoid: R=a+b, r=b, d=b*amplitude, R-r=a.
      const d = b * amplitude;
      return [(a * Math.cos(t) + d * Math.cos(a / b * t + phase)) / (a + b), (a * Math.sin(t) - d * Math.sin(a / b * t + phase)) / (a + b)];
    }
    case "harmonic": return [amplitude * (0.65 * Math.sin(a * t + phase) + 0.35 * Math.sin(b * t)), amplitude * (0.65 * Math.cos(b * t) + 0.35 * Math.cos(a * t - phase))];
  }
}
export function formulaFamily(values: Values): CurveFamily {
  const family = values.curve;
  return family === "rose" || family === "spirograph" || family === "harmonic" ? family : "lissajous";
}
export function formulaSamples(family: CurveFamily, a: number, b: number): number {
  return Math.min(2400, Math.max(720, Math.ceil(curvePeriod(family, a, b) / TAU * Math.max(a, b) * 32)));
}
