const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const cache = new Map();
function load(file) {
  const filename = path.resolve(__dirname, "../features/playground/core", file + ".ts");
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  cache.set(filename, module);
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } });
  new Function("exports", "module", "require", outputText)(module.exports, module, (name) => load(name.replace(/^\.\//, "")));
  return module.exports;
}
const { normalizeValues, randomizeValues } = load("parameters");
const { parsePresets, serializePresets, presetKey, MAX_PRESETS } = load("presets");
const { canvasSize, frameDelta, MAX_PIXELS } = load("runtime");
const label = { en: "Value", th: "ค่า" };
const schema = [
  { id: "n", kind: "range", label, min: 0, max: 2, step: 0.1, initial: 1 },
  { id: "enabled", kind: "toggle", label, initial: true },
  { id: "mode", kind: "select", label, initial: "a", options: [{ value: "a", label }, { value: "b", label }] },
  { id: "text", kind: "text", label, initial: "abc", maxLength: 4 },
];

test("defaults, clamp, quantize and discard unknown or invalid parameter values", () => {
  assert.deepEqual(normalizeValues(schema, null), { n: 1, enabled: true, mode: "a", text: "abc" });
  assert.deepEqual(normalizeValues(schema, { n: 1.26, enabled: "yes", mode: "c", text: "abcdef", extra: 10 }), { n: 1.3, enabled: true, mode: "a", text: "abcd" });
  assert.equal(normalizeValues(schema, { n: Infinity }).n, 1);
  assert.equal(normalizeValues(schema, { n: -3 }).n, 0);
  assert.equal(normalizeValues(schema, { n: 9 }).n, 2);
});
test("randomize respects schema, endpoints and preserves text", () => {
  assert.deepEqual(randomizeValues(schema, { text: "hey" }, () => 0), { n: 0, enabled: false, mode: "a", text: "hey" });
  assert.deepEqual(randomizeValues(schema, { text: "hey" }, () => 0.999), { n: 2, enabled: true, mode: "b", text: "hey" });
});
test("presets are versioned, normalized, bounded and scoped", () => {
  const row = { id: "1", name: " demo ", values: { n: 99 } };
  const actual = parsePresets(serializePresets([row]), schema);
  assert.deepEqual(actual, [{ id: "1", name: "demo", values: { n: 2, enabled: true, mode: "a", text: "abc" } }]);
  assert.deepEqual(parsePresets("{", schema), []);
  assert.deepEqual(parsePresets(JSON.stringify({ version: 2, presets: [row] }), schema), []);
  assert.equal(parsePresets(serializePresets([row, row]), schema).length, 1);
  assert.equal(parsePresets(JSON.stringify({ version: 1, presets: Array.from({ length: 40 }, (_, i) => ({ ...row, id: String(i) })) }), schema).length, MAX_PRESETS);
  assert.notEqual(presetKey("a"), presetKey("b"));
});
test("canvas dimensions stay positive and backing buffer respects pixel budget", () => {
  assert.deepEqual(canvasSize(400, 300, 3), { width: 400, height: 300, pixelRatio: 2, backingWidth: 800, backingHeight: 600 });
  const large = canvasSize(4000, 3000, 3);
  assert.ok(large.backingWidth * large.backingHeight <= MAX_PIXELS);
  assert.equal(canvasSize(0, 0, NaN).backingWidth, 1);
});
test("frame delta resets and clamps long or negative intervals", () => {
  assert.equal(frameDelta(null, 1000), 0);
  assert.equal(frameDelta(1000, 1016), 0.016);
  assert.equal(frameDelta(1000, 900), 0);
  assert.equal(frameDelta(1000, 5000), 0.05);
});
