const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// Use the installed TypeScript compiler; no additional test dependency.
const source = fs.readFileSync(path.join(__dirname, "../features/playground/registry.ts"), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } });
const registry = { exports: {} };
new Function("exports", "module", outputText)(registry.exports, registry);
const { experiments, categories, galleryFilters, filterExperiments, galleryCounts, getExperiment } = registry.exports;

test("all returns the complete registry in stable order", () => {
  assert.deepEqual(filterExperiments("all"), experiments);
  assert.equal(experiments.length >= 8, true);
  for (const item of experiments) assert.equal(getExperiment(item.slug), item);
});
test("category filters are disjoint, exhaustive and counted correctly", () => {
  const counts = galleryCounts();
  const actual = [];
  for (const category of galleryFilters.filter((item) => item !== "all")) {
    const matches = filterExperiments(category);
    assert.equal(matches.every((item) => item.category === category), true);
    assert.equal(counts[category], matches.length);
    actual.push(...matches.map((item) => item.slug));
    assert.ok(categories[category].en && categories[category].th);
  }
  assert.deepEqual(actual.sort(), experiments.map((item) => item.slug).sort());
  assert.equal(counts.all, experiments.length);
});
test("registry contains unique IDs, safe slugs and bilingual descriptions", () => {
  assert.equal(new Set(experiments.map((item) => item.id)).size, experiments.length);
  assert.equal(new Set(experiments.map((item) => item.slug)).size, experiments.length);
  for (const item of experiments) {
    assert.match(item.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(item.description.en && item.description.th);
    assert.ok(["planned", "ready"].includes(item.status));
  }
  assert.equal(getExperiment("not-an-experiment"), undefined);
});
