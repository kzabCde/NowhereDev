import type { LocalizedText } from "@/components/providers/LanguageProvider";

import { normalizeColor, rgbToHex } from "./colors";

type Common = { id: string; label: LocalizedText };
export type Parameter =
  | (Common & { kind: "range"; min: number; max: number; step: number; initial: number })
  | (Common & { kind: "toggle"; initial: boolean })
  | (Common & { kind: "select"; initial: string; options: readonly { value: string; label: LocalizedText }[] })
  | (Common & { kind: "color"; initial: string })
  | (Common & { kind: "text"; initial: string; maxLength: number });
export type Values = Record<string, number | boolean | string>;

export function normalizeValue(field: Parameter, raw: unknown): Values[string] {
  switch (field.kind) {
    case "range": {
      const value = typeof raw === "number" && Number.isFinite(raw) ? raw : field.initial;
      const bounded = Math.min(field.max, Math.max(field.min, value));
      const snapped = field.min + Math.round((bounded - field.min) / field.step) * field.step;
      return Math.min(field.max, Math.max(field.min, Number(snapped.toPrecision(12))));
    }
    case "toggle": return typeof raw === "boolean" ? raw : field.initial;
    case "select": return typeof raw === "string" && field.options.some((option) => option.value === raw) ? raw : field.initial;
    case "color": return normalizeColor(raw, field.initial);
    case "text": return typeof raw === "string" ? raw.slice(0, field.maxLength) : field.initial.slice(0, field.maxLength);
  }
}
export function normalizeValues(schema: readonly Parameter[], input: unknown): Values {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input as Record<string, unknown> : {};
  return Object.fromEntries(schema.map((field) => [field.id, normalizeValue(field, Object.prototype.hasOwnProperty.call(source, field.id) ? source[field.id] : undefined)]));
}
export function randomizeValues(schema: readonly Parameter[], current: Values, random = Math.random): Values {
  const values = normalizeValues(schema, current);
  const next = () => Math.max(0, Math.min(0.999999999999, random()));
  return Object.fromEntries(schema.map((field) => {
    switch (field.kind) {
      case "range": return [field.id, normalizeValue(field, field.min + Math.floor(next() * (Math.floor((field.max - field.min) / field.step + 1e-9) + 1)) * field.step)];
      case "toggle": return [field.id, next() >= 0.5];
      case "select": return [field.id, field.options[Math.floor(next() * field.options.length)]?.value ?? field.initial];
      case "color": return [field.id, rgbToHex([Math.floor(next()*256),Math.floor(next()*256),Math.floor(next()*256)])];
      case "text": return [field.id, values[field.id]];
    }
  }));
}
