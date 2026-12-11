const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const cache=new Map();
function load(filename){
  filename=path.resolve(filename);if(cache.has(filename))return cache.get(filename).exports;
  const mod={exports:{}};cache.set(filename,mod);
  const {outputText}=ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}});
  new Function("exports","module","require",outputText)(mod.exports,mod,name=>load(path.resolve(path.dirname(filename),name+".ts")));
  return mod.exports;
}
const root=path.resolve(__dirname,"../features/playground");
const {FluidField,fluidSchema}=load(root+"/experiments/fluid/model.ts");
const {ParticleField,targetPoint,particleSchema}=load(root+"/experiments/particles/model.ts");
const {pointerSample}=load(root+"/core/runtime.ts");
const {normalizeValues}=load(root+"/core/parameters.ts");
const {experiments}=load(root+"/registry.ts");
const settings={viscosity:0.0003,diffusion:0.0001,dissipation:0.15};
const ps={shape:"ring",spring:8,damping:4,force:2,radius:0.5,mode:"repel",rotation:0};
const sum=a=>a.reduce((s,v)=>s+v,0);
test("normalized pointer samples clamp positions and deltas; fresh input has no stale velocity",()=>{
  const a=pointerSample(-1,2);assert.deepEqual(a,{x:0,y:1,dx:0,dy:0,active:true});
  const b=pointerSample(1,0,a);assert.equal(b.dx,0.2);assert.equal(b.dy,-0.2);
  assert.equal(pointerSample(0.5,0.5,{...b,active:false}).dx,0);
  assert.equal(pointerSample(NaN,Infinity).x,0.5);
});
test("fluid injection changes dye and velocity, release does not inject",()=>{
  const f=new FluidField(32);const p={...pointerSample(0.5,0.5),dx:0.1};
  f.inject(p,0.1,1);assert.ok(sum(f.dye)>0);assert.ok(f.u.some(v=>Math.abs(v)>0.01));
  const old=f.dye.slice();f.inject({...p,active:false},0.1,1);assert.deepEqual(f.dye,old);
});
test("fluid transport evolves field and stays finite under repeated maximum inputs",()=>{
  for(const n of [32,48,64]){
    const f=new FluidField(n);f.seed();const initial=f.dye.slice();
    for(let i=0;i<40;i++){
      f.inject({x:(i%10)/9,y:0.5,dx:0.2,dy:-0.2,active:true},0.18,2);
      f.step(0.05,{viscosity:0.003,diffusion:0.001,dissipation:0.3});
    }
    assert.notDeepEqual(f.dye,initial);
    assert.ok(f.dye.every(v=>Number.isFinite(v)&&v>=0&&v<=4));
    for(const a of [f.u,f.v])assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=3));
  }
});
test("fluid diffusion spreads dye, viscosity damps velocity, and decay reduces mass",()=>{
  const a=new FluidField(32),b=new FluidField(32);
  for(const f of [a,b])f.dye[f.index(16,16)]=1;
  a.step(0.05,{viscosity:0,diffusion:0,dissipation:0});
  b.step(0.05,{viscosity:0,diffusion:0.001,dissipation:1});
  assert.ok(b.dye[b.index(17,16)]>0);
  assert.ok(sum(b.dye)<sum(a.dye));
  const c=new FluidField(32),d=new FluidField(32);
  for(const f of [c,d]){f.seed();f.step(0.05,{viscosity:f===c?0:0.003,diffusion:0,dissipation:0});}
  const energy=f=>sum(f.u.map(v=>v*v))+sum(f.v.map(v=>v*v));
  assert.ok(energy(d)<energy(c));
});
test("all particle targets are finite, and distinct shapes differ",()=>{
  for(const shape of ["sphere","ring","spiral","grid"])for(let i=0;i<1000;i++){
    assert.ok(targetPoint(shape,i,1000,0.1).every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  }
  assert.notDeepEqual(targetPoint("ring",50,100),targetPoint("grid",50,100));
});
test("particle morph converges to target shape and paused snap clears velocity",()=>{
  const f=new ParticleField(500,"sphere");
  const distance=()=>sum(f.x.map((x,i)=>Math.hypot(x-targetPoint("ring",i,f.count)[0],f.y[i]-targetPoint("ring",i,f.count)[1])));
  const before=distance();for(let i=0;i<180;i++)f.step(1/60,ps);
  assert.ok(distance()<before*0.03);
  f.snap("grid",0);assert.ok(f.vx.every(v=>v===0)&&f.vy.every(v=>v===0));
});
test("attraction and repulsion produce opposite radial impulses",()=>{
  const a=new ParticleField(100,"ring"),b=new ParticleField(100,"ring");
  const p=pointerSample(0.5,0.5);
  a.impulse(p,{...ps,mode:"attract"});b.impulse(p,ps);
  const radial=f=>f.vx[0]*(f.x[0]-0.5)+f.vy[0]*(f.y[0]-0.5);
  assert.ok(radial(a)<0);assert.ok(radial(b)>0);
});
test("particle maximum count remains bounded during repeated interaction",()=>{
  const f=new ParticleField(3000,"grid");
  for(let i=0;i<90;i++){
    f.impulse(pointerSample(0.5,0.5),{...ps,force:3});
    f.step(0.05,{...ps,shape:"spiral",rotation:i*0.1,force:3},pointerSample(0.5,0.5));
  }
  for(const a of [f.x,f.y])assert.ok(a.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  for(const a of [f.vx,f.vy])assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=2));
});
test("M05 schemas stay bounded and the first four modules are ready",()=>{
  assert.equal(normalizeValues(fluidSchema,{resolution:"1024"}).resolution,"48");
  assert.equal(normalizeValues(particleSchema,{count:999999}).count,30000);
  for(const slug of ["formula","typography","fluid","particles"])assert.equal(experiments.find(e=>e.slug===slug).status,"ready");
});
