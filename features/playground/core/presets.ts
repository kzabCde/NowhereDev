import { normalizeValues, type Parameter, type Values } from "./parameters";

export type Preset = { id: string; name: string; values: Values };
export const MAX_PRESETS = 20;
export const presetKey = (slug: string) => "nowheredev:playground:presets:v1:" + slug;
export function parsePresets(raw: string | null, schema: readonly Parameter[]): Preset[] {
  if (!raw || raw.length > 200_000) return [];
  try {
    const data = JSON.parse(raw);
    if (data?.version !== 1 || !Array.isArray(data.presets)) return [];
    const seen = new Set<string>();
    const result: Preset[] = [];
    for (const row of data.presets) {
      if (result.length === MAX_PRESETS) break;
      if (!row || typeof row.id !== "string" || !row.id || row.id.length > 100 || seen.has(row.id) || typeof row.name !== "string" || !row.name.trim() || !row.values || typeof row.values !== "object" || Array.isArray(row.values)) continue;
      seen.add(row.id);
      result.push({ id: row.id, name: row.name.trim().slice(0, 60), values: normalizeValues(schema, row.values) });
    }
    return result;
  } catch { return []; }
}
export function serializePresets(presets: readonly Preset[]): string {
  return JSON.stringify({ version: 1, presets: presets.slice(0, MAX_PRESETS) });
}
