const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const cache=new Map();
function load(filename){
  filename=path.resolve(filename);if(cache.has(filename))return cache.get(filename).exports;
  const mod={exports:{}};cache.set(filename,mod);
  const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(filename,"utf8"),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}});
  assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  new Function("exports","module","require",outputText)(mod.exports,mod,name=>load(path.resolve(path.dirname(filename),name+".ts")));
  return mod.exports;
}
const root=path.resolve(__dirname,"../features/playground/experiments/particles");
const {ParticleField}=load(root+"/model.ts");
const {MAX_PARTICLES,CPU_PARTICLE_LIMIT,seededRandom,SpatialHash}=load(root+"/pool.ts");
const settings={shape:"sphere",spring:8,damping:4,force:2,radius:0.25,mode:"repel",rotation:0};
test("P01 fixed pool preserves prefix positions and velocity when resizing",()=>{
  const f=new ParticleField(1000,"sphere");f.step(1/60,{...settings,shape:"ring"});
  const x=f.x.slice(),vx=f.vx.slice(),buffer=f.x.buffer;
  f.resize(30000,"ring",0);assert.equal(f.count,MAX_PARTICLES);assert.equal(f.x.buffer,buffer);
  assert.deepEqual(f.x.slice(0,1000),x);assert.deepEqual(f.vx.slice(0,1000),vx);
  f.resize(500,"ring",0);assert.equal(f.x.buffer,buffer);assert.deepEqual(f.x,x.slice(0,500));
  f.resize(100000,"ring",0);assert.equal(f.count,MAX_PARTICLES);assert.equal(f.vx[501],0);
});
test("P01 fixed timestep gives equivalent static-target results across frame grouping",()=>{
  const a=new ParticleField(200,"sphere"),b=new ParticleField(200,"sphere"),s={...settings,shape:"ring"};
  for(let i=0;i<60;i++)a.step(1/60,s);
  for(let i=0;i<120;i++)b.step(1/120,s);
  assert.deepEqual(a.x,b.x);assert.deepEqual(a.vy,b.vy);
});
test("P01 spatial queries match brute force and respect query budget",()=>{
  const f=new ParticleField(5000,"sphere"),grid=new SpatialHash();grid.rebuild(f.x,f.y,f.count);
  const found=[];grid.query(f.x,f.y,0.5,0.5,0.25,i=>found.push(i));
  const expected=[];for(let i=0;i<f.count;i++)if(Math.hypot(f.x[i]-0.5,f.y[i]-0.5)<=0.25)expected.push(i);
  assert.deepEqual(found.sort((a,b)=>a-b),expected);assert.equal(grid.query(f.x,f.y,0.5,0.5,1,()=>{},10),10);
});
test("P01 seeded random is reproducible and bounded",()=>{
  const a=seededRandom(17),b=seededRandom(17);
  for(let i=0;i<100;i++){const v=a();assert.equal(v,b());assert.ok(v>=0&&v<1);}
});
test("P01 30000 particles remain finite under maximum input and invalid settings",()=>{
  const f=new ParticleField(MAX_PARTICLES,"grid");
  for(let i=0;i<20;i++){f.impulse({x:0.5,y:0.5,active:true},{...settings,force:3});f.step(0.05,{...settings,shape:"spiral",rotation:i/10,force:3});}
  f.step(0.05,{...settings,force:NaN,spring:Infinity,rotation:NaN});
  for(const a of [f.x,f.y])assert.ok(a.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  for(const a of [f.vx,f.vy])assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=2));
});

const {particleBudget,particleCount,createGpuParticles}=load(root+"/gpu.ts");
test("P02 renderer budgets clamp actual count and preserve requested count",()=>{
  assert.equal(particleBudget("canvas2d","high",1000),5000);
  assert.equal(particleBudget("webgl2","auto",320),5000);
  assert.equal(particleBudget("webgl2","auto",1024),15000);
  assert.equal(particleBudget("webgl2","high",320),30000);
  assert.deepEqual(particleCount(30000,"canvas2d","high",320),{backend:"canvas2d",requested:30000,active:5000,limit:5000});
  assert.equal(particleCount(100000,"webgl2","high",1000).active,30000);
});
test("P02 missing browser GPU capability returns explicit fallback",()=>{assert.equal(createGpuParticles(),null);});
test("P02 renderer fallback reports cap and retains same presentation canvas",()=>{
  const {particleRenderer}=load(root+"/renderer.ts");
  const ctx=new Proxy({}, {set(t,k,v){t[k]=v;return true;},get(t,k){return t[k]??(()=>{});}});
  const canvas={getContext:()=>ctx,width:320,height:320,dataset:{}};
  const r=particleRenderer(canvas);
  try{r.draw({width:320,height:320,pixelRatio:1,delta:0,elapsed:0,values:{shape:"sphere",count:30000,renderQuality:"high",renderBackend:"auto",speed:0,spring:8,damping:4,force:1,radius:0.2,size:1}});
    assert.equal(canvas.dataset.particleBackend,"canvas2d");assert.equal(canvas.dataset.particleCount,"5000");
  }finally{r.dispose();}
});

const {SHAPES,targetPoint3D,rotatedTarget}=load(root+"/formation.ts");
const {projectPoint,screenToWorld,ProjectedParticles}=load(root+"/projection.ts");
test("P03 ten formations have finite bounded XYZ and volumetric shapes have actual depth",()=>{
  assert.equal(SHAPES.length,10);
  for(const shape of SHAPES){
    const points=Array.from({length:300},(_,i)=>targetPoint3D(shape,i,300,"3d"));
    assert.ok(points.every(p=>[p.x,p.y,p.z].every(v=>Number.isFinite(v)&&v>=0&&v<=1)),shape);
    if(!["ring","spiral","grid"].includes(shape))assert.ok(points.some(p=>Math.abs(p.z-0.5)>0.05),shape);
    assert.ok(points.every((p,i)=>targetPoint3D(shape,i,300,"2d").z===0.5));
  }
});
test("P03 resizing preserves XYZ and velocities; shape changes morph without snap",()=>{
  const f=new ParticleField(200,"sphere",1,"3d");
  const before=f.z.slice(),zbuf=f.z.buffer;
  f.step(1/60,{...settings,dimension:"3d",shape:"torus"});
  assert.notDeepEqual(f.z,before);assert.ok(f.vz.some(v=>Math.abs(v)>0));
  const z=f.z.slice(),vz=f.vz.slice();f.resize(500,"cube",0,"3d");
  assert.equal(f.z.buffer,zbuf);assert.deepEqual(f.z.slice(0,200),z);assert.deepEqual(f.vz.slice(0,200),vz);
  for(let i=0;i<240;i++)f.step(1/60,{...settings,shape:"cube",dimension:"3d"});
  const distance=f.z.reduce((s,v,i)=>s+Math.abs(v-targetPoint3D("cube",i,f.count).z),0)/f.count;
  assert.ok(distance<0.002,distance);
});
test("P03 true Y-axis rotation changes depth and preserves radial distance",()=>{
  const p=rotatedTarget(0.3,0,0,Math.PI/2,"3d");
  assert.ok(Math.abs(p.x-0.5)<1e-8&&Math.abs(p.z-0.2)<1e-8);
  const f=new ParticleField(100,"cube",1,"3d"),before=f.z.slice();
  f.step(0.05,{...settings,shape:"cube",dimension:"3d",rotation:Math.PI/2});
  assert.notDeepEqual(f.z,before);
});
test("P03 fixed perspective scales depth and maps center-plane pointer consistently",()=>{
  const near=projectPoint({x:0.5,y:0.5,z:0.9},"3d",640,320),far=projectPoint({x:0.5,y:0.5,z:0.1},"3d",640,320);
  assert.ok(near.scale>far.scale);
  const p=screenToWorld(0.61,0.37,"3d",640,320),q=projectPoint(p,"3d",640,320);
  assert.ok(Math.abs(q.x-0.61)<1e-7&&Math.abs(q.y-0.37)<1e-7);
  const f=new ParticleField(100,"sphere",1,"3d"),buffer=new ProjectedParticles();buffer.update(f,"3d",640,320);
  assert.equal(buffer.count,100);assert.ok(buffer.scale.some(v=>v>1));assert.ok(Math.abs(buffer.x[0]-projectPoint({x:f.x[0],y:f.y[0],z:f.z[0]},"3d",640,320).x)<1e-6);
  buffer.update(f,"2d",640,320);assert.equal(buffer.x[0],f.x[0]);assert.equal(buffer.scale[0],1);
});
test("P03 3D pointer force affects Z and 30k simulation stays bounded",()=>{
  const f=new ParticleField(MAX_PARTICLES,"sphere",1,"3d");
  const pointer={x:0.5,y:0.5,z:0.5,active:true},s={...settings,dimension:"3d",mode:"attract",radius:0.5};
  f.impulse(pointer,s);assert.ok(f.vz.some(v=>Math.abs(v)>0.01));
  for(let i=0;i<12;i++)f.step(0.05,{...s,shape:"torus",rotation:i*0.1},pointer);
  for(const a of [f.x,f.y,f.z])assert.ok(a.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  for(const a of [f.vx,f.vy,f.vz])assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=2));
});
