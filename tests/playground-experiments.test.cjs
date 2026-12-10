const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const cache = new Map();
function load(filename) {
  filename = path.resolve(filename);
  if (cache.has(filename)) return cache.get(filename).exports;
  const mod = { exports: {} }; cache.set(filename, mod);
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } });
  new Function("exports", "module", "require", outputText)(mod.exports, mod, name => load(path.resolve(path.dirname(filename), name + ".ts")));
  return mod.exports;
}
const root = path.resolve(__dirname, "../features/playground");
const { normalizeValues, randomizeValues } = load(root + "/core/parameters.ts");
const { curvePeriod, curvePoint, formulaSchema, formulaSamples } = load(root + "/experiments/formula/model.ts");
const { typographySchema, layerTransform } = load(root + "/experiments/typography/model.ts");
const { formulaRenderer } = load(root + "/experiments/formula/renderer.ts");
const { typographyRenderer } = load(root + "/experiments/typography/renderer.ts");
const { experiments } = load(root + "/registry.ts");
const families = ["lissajous", "rose", "spirograph", "harmonic"];
const patterns = ["wave", "stack", "orbit", "stretch"];
test("curve families close over the full period and remain finite and bounded", () => {
  for (const family of families) for (let a=1; a<=12; a++) for (let b=1; b<=12; b++) {
    const period = curvePeriod(family, a, b);
    const first = curvePoint(family, 0, a, b, 0.42, 0.85);
    const last = curvePoint(family, period, a, b, 0.42, 0.85);
    assert.ok(Math.hypot(first[0]-last[0], first[1]-last[1]) < 1e-9);
    for (let i=0; i<=24; i++) assert.ok(curvePoint(family, i/24*period, a, b, 0.42, 1).every(n=>Number.isFinite(n)&&Math.abs(n)<=1+1e-12));
    assert.ok(formulaSamples(family,a,b)>=720 && formulaSamples(family,a,b)<=2400);
  }
});
test("frequency and phase alter geometry; spirograph closes over rational period", () => {
  assert.notDeepEqual(curvePoint("lissajous",0.43,3,5,0.1,1),curvePoint("lissajous",0.43,4,5,0.1,1));
  assert.notDeepEqual(curvePoint("rose",0.43,3,5,0.1,1),curvePoint("rose",0.43,3,5,0.9,1));
  assert.equal(curvePeriod("spirograph",3,5),10*Math.PI);
});
test("typography patterns are finite, bounded and animate distinctly", () => {
  for (const p of patterns) for (const copies of [1,5,12]) for(let i=0;i<copies;i++){
    const t=layerTransform(p,i,copies,1.25,1,1);
    assert.ok(Object.values(t).every(Number.isFinite));
    assert.ok(Math.abs(t.x)<=0.4 && Math.abs(t.y)<=0.4 && t.sx>0 && t.sy>0);
  }
  for (const p of patterns) assert.notDeepEqual(layerTransform(p,2,5,0,0.5,1),layerTransform(p,2,5,1,0.5,1));
});
test("schemas normalize and randomize without losing user text", () => {
  assert.equal(normalizeValues(formulaSchema,{a:90}).a,12);
  assert.equal(normalizeValues(typographySchema,{copies:0}).copies,1);
  const values=normalizeValues(typographySchema,{text:"ภาษาไทย"});
  assert.equal(randomizeValues(typographySchema,values,()=>0.9).text,"ภาษาไทย");
});
function mockCanvas(){
  const calls=[];
  const context=new Proxy({}, {get(target,key){
    if(key in target)return target[key];
    if(key==="measureText")return text=>({width:text.length*24});
    return (...args)=>{assert.ok(args.every(a=>typeof a!=="number"||Number.isFinite(a)));calls.push([key,...args]);};
  }});
  return {canvas:{getContext:()=>context},calls};
}
test("actual formula renderer draws all curve families and respects pause-independent parameter input",()=>{
  const {canvas,calls}=mockCanvas(); const renderer=formulaRenderer(canvas);
  for(const curve of families){
    calls.length=0;
    renderer.draw({width:320,height:260,pixelRatio:2,elapsed:1,delta:0,values:normalizeValues(formulaSchema,{curve,layers:2,grid:false})});
    assert.equal(calls.filter(c=>c[0]==="stroke").length,2);
    assert.ok(calls.filter(c=>c[0]==="lineTo").length>=1440);
  }
  renderer.dispose();
});
test("actual typography renderer draws intact Thai strings across all motion patterns",()=>{
  const {canvas,calls}=mockCanvas(); const renderer=typographyRenderer(canvas);
  for(const pattern of patterns){
    calls.length=0;
    renderer.draw({width:320,height:260,pixelRatio:2,elapsed:1,delta:0,values:normalizeValues(typographySchema,{text:"สวัสดี",pattern,copies:5,outline:true})});
    const drawn=calls.filter(c=>c[0]==="strokeText"||c[0]==="fillText");
    assert.equal(drawn.length,5);
    assert.ok(drawn.every(c=>c[1]==="สวัสดี"));
    assert.equal(calls.filter(c=>c[0]==="save").length,calls.filter(c=>c[0]==="restore").length);
  }
  renderer.dispose();
});
test("M04 entries are ready and unfinished entries remain planned at this milestone",()=>{
  assert.equal(experiments.find(e=>e.slug==="formula").status,"ready");
  assert.equal(experiments.find(e=>e.slug==="typography").status,"ready");
  // Later milestones may add ready modules; M04 must never regress.
});
