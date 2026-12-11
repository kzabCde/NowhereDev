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

const {cameraFromValues,cameraGesture,cameraNavigationEnabled,DEFAULT_CAMERA,CAMERA_DEFAULTS}=load(root+"/camera.ts");
test("P04 camera input bounds, legacy default and independent navigation modes",()=>{
  assert.deepEqual(cameraFromValues({}),DEFAULT_CAMERA);
  const c=cameraFromValues({cameraYaw:360,cameraPitch:100,cameraZoom:999,cameraPanX:-10,cameraPanY:NaN,cameraProjection:"orthographic"});
  assert.equal(c.yaw,0);assert.equal(c.pitch,85);assert.equal(c.zoom,3);assert.equal(c.panX,-1);assert.equal(c.panY,0);assert.equal(c.projection,"orthographic");
  assert.equal(cameraNavigationEnabled({dimension:"2d",navigationMode:"orbit"}),false);
  assert.equal(cameraNavigationEnabled({dimension:"3d",navigationMode:"force"}),false);
  assert.equal(cameraNavigationEnabled({dimension:"3d",navigationMode:"pan"}),true);
});
test("P04 orbit, pan, pinch and wheel update only camera values with bounded angles",()=>{
  const v={...CAMERA_DEFAULTS,dimension:"3d",navigationMode:"orbit",autoOrbit:true};
  const p=cameraGesture(v,{kind:"drag",dx:0.1,dy:0.2,scale:1},30);
  assert.equal(p.cameraYaw,78);assert.equal(p.cameraPitch,20);assert.equal(p.autoOrbit,false);
  assert.equal(p.cameraPanX,0);
  const pan=cameraGesture({...v,navigationMode:"pan"},{kind:"drag",dx:0.1,dy:-0.2,scale:1});
  assert.equal(pan.cameraPanX,0.1);assert.equal(pan.cameraPanY,-0.2);
  const pinch=cameraGesture(v,{kind:"pinch",dx:0.1,dy:0,scale:1.5});assert.equal(pinch.cameraZoom,1.5);assert.equal(pinch.cameraPanX,0.1);
  assert.equal(cameraGesture({...v,cameraZoom:2.8},{kind:"wheel",dx:0,dy:0,scale:2}).cameraZoom,3);
  assert.deepEqual(cameraGesture({...v,navigationMode:"force"},{kind:"drag",dx:0.1,dy:0.1,scale:1}),{});
});
test("P04 inverse camera center-plane mapping works across angles, aspect ratios and projections",()=>{
  for(const projection of ["perspective","orthographic"])for(const yaw of [0,90,179,359])for(const pitch of [-85,0,85]){
    const c={...DEFAULT_CAMERA,yaw,pitch,projection,zoom:1.7,panX:0.15,panY:-0.1};
    const p=screenToWorld(0.6,0.35,"3d",700,320,c),q=projectPoint(p,"3d",700,320,c);
    assert.ok(Math.abs(q.x-0.6)<1e-8&&Math.abs(q.y-0.35)<1e-8);
  }
  const c={...DEFAULT_CAMERA,yaw:0,pitch:0,projection:"orthographic",zoom:2};
  assert.equal(projectPoint({x:0.5,y:0.5,z:0.1},"3d",500,500,c).scale,2);
  assert.equal(projectPoint({x:0.5,y:0.5,z:0.9},"3d",500,500,c).scale,2);
  const noDepth={...c,projection:"perspective",attenuation:false};
  assert.equal(projectPoint({x:0.5,y:0.5,z:0.9},"3d",500,500,noDepth).opacity,1);
});
test("P04 camera projections change rendered buffers without mutating XYZ physics",()=>{
  const f=new ParticleField(MAX_PARTICLES,"cube",1,"3d"),p=new ProjectedParticles();
  const before=[f.x.slice(),f.y.slice(),f.z.slice(),f.vx.slice(),f.vy.slice(),f.vz.slice()];
  p.update(f,"3d",800,400);const x=p.x.slice(0,f.count);
  const c={...DEFAULT_CAMERA,yaw:120,pitch:35,zoom:2,panX:0.1};p.update(f,"3d",800,400,c);
  assert.notDeepEqual(p.x.slice(0,f.count),x);
  assert.ok(p.opacity.every(v=>Number.isFinite(v)&&v>=0.4&&v<=1));
  [f.x,f.y,f.z,f.vx,f.vy,f.vz].forEach((a,i)=>assert.deepEqual(a,before[i]));
  const q=projectPoint({x:f.x[0],y:f.y[0],z:f.z[0]},"3d",800,400,c);
  assert.ok(Math.abs(q.x-p.x[0])<1e-6&&Math.abs(q.opacity-p.opacity[0])<1e-6);
});
test("P04 renderer separates navigation from force and supports camera reset while paused",()=>{
  const {particleRenderer}=load(root+"/renderer.ts");
  const ctx=new Proxy({}, {set(t,k,v){t[k]=v;return true;},get(t,k){return t[k]??(()=>{});}});
  const canvas={getContext:()=>ctx,width:320,height:320,dataset:{}};
  const r=particleRenderer(canvas);
  const frame={width:320,height:320,pixelRatio:1,delta:0,elapsed:0,values:{...CAMERA_DEFAULTS,dimension:"3d",navigationMode:"orbit",shape:"cube",count:1000,renderBackend:"canvas",speed:0,spring:8,damping:4,force:1,radius:0.2,size:1}};
  try{
    r.draw(frame);const patch=r.navigation.apply({kind:"drag",dx:0.2,dy:0.1,scale:1},frame.values);
    r.draw({...frame,values:{...frame.values,...patch}});assert.equal(Number(canvas.dataset.cameraYaw),72);
    r.draw({...frame,values:{...frame.values,autoOrbit:true},delta:0.05});assert.ok(Number(canvas.dataset.cameraYaw)>24);
    r.draw(frame);assert.equal(Number(canvas.dataset.cameraYaw),24);assert.equal(canvas.dataset.particleCount,"1000");
  }finally{r.dispose();}
});

const {FORCE_TYPES,normalizeForce,prepareForce,accumulateForce,falloffWeight,limitAcceleration}=load(root+"/forces.ts");
const source={type:"attract",strength:2,radius:0.5,falloff:"linear",azimuth:0,elevation:90,x:0.5,y:0.5,z:0.5};
function vector(type,position={x:0.6,y:0.5,z:0.6},dimension="3d",overrides={}){
  const out={x:0,y:0,z:0};accumulateForce(out,prepareForce({...source,type,...overrides},dimension),position.x,position.y,position.z,0.2,dimension);return out;
}
test("P05 all six fields finite, correct direction, bounded radius and 2D compatibility",()=>{
  assert.equal(FORCE_TYPES.length,6);
  for(const type of FORCE_TYPES){const v=vector(type);assert.ok(Object.values(v).every(Number.isFinite));assert.deepEqual(vector(type,{x:1,y:1,z:1}),{x:0,y:0,z:0});assert.equal(vector(type,undefined,"2d").z,0);}
  assert.ok(vector("attract").x<0&&vector("attract").z<0);
  assert.ok(vector("repel").x>0&&vector("repel").z>0);
  assert.ok(vector("gravity").z<0);assert.ok(vector("wind").z>0);
  assert.ok(vector("vortex").y>0);
  assert.notDeepEqual(vector("turbulence"),{x:0,y:0,z:0});
});
test("P05 falloff, input sanitization and summed acceleration cap",()=>{
  assert.equal(falloffWeight(1,"constant"),0);assert.equal(falloffWeight(0.5,"linear"),0.5);
  assert.equal(falloffWeight(0.5,"quadratic"),0.25);assert.equal(falloffWeight(0.5,"smooth"),0.5);
  assert.equal(normalizeForce({strength:999,radius:NaN,type:"bad"}).strength,3);
  assert.equal(normalizeForce({radius:NaN}).radius,0.2);
  const out={x:100,y:100,z:100};limitAcceleration(out);assert.ok(Math.abs(Math.hypot(out.x,out.y,out.z)-12)<1e-8);
});
test("P05 fields drive actual XYZ velocities and fixed-step turbulence is reproducible",()=>{
  const a=new ParticleField(1000,"sphere",1,"3d"),b=new ParticleField(1000,"sphere",1,"3d");
  const s={...settings,dimension:"3d",spring:0,damping:0,forcePoints:[{...source,type:"turbulence",radius:1}]};
  for(let i=0;i<30;i++)a.step(1/60,s);for(let i=0;i<60;i++)b.step(1/120,s);
  assert.deepEqual(a.z,b.z);assert.deepEqual(a.vz,b.vz);assert.ok(a.vz.some(v=>Math.abs(v)>0.01));
});
test("P05 central gravity acts without pointer and zero-strength field is inert",()=>{
  const a=new ParticleField(100,"sphere",1,"3d"),b=new ParticleField(100,"sphere",1,"3d");
  const s={...settings,dimension:"3d",spring:0,damping:0,centralGravity:2};
  const d=Math.hypot(a.x[0]-0.5,a.y[0]-0.5,a.z[0]-0.5);a.step(0.05,s);
  assert.ok(Math.hypot(a.x[0]-0.5,a.y[0]-0.5,a.z[0]-0.5)<d);
  b.step(0.05,{...s,centralGravity:0,forcePoints:[{...source,strength:0}]});assert.ok(b.vz.every(v=>v===0));
});
test("P05 30k particles under overlapping strong fields stay within velocity/world bounds",()=>{
  const f=new ParticleField(MAX_PARTICLES,"cube",1,"3d"),points=Array.from({length:8},(_,i)=>({...source,type:FORCE_TYPES[i%6],strength:3,radius:1}));
  for(let i=0;i<8;i++)f.step(0.05,{...settings,dimension:"3d",shape:"cube",forcePoints:points,centralGravity:3});
  for(const a of [f.x,f.y,f.z])assert.ok(a.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  for(const a of [f.vx,f.vy,f.vz])assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=2));
});

const {MAX_FORCE_POINTS,parseForcePoints,serializeForcePoints,addForcePoint,updateForcePoint}=load(root+"/forcePoints.ts");
test("P06 eight stable slots, editable properties, reuse removed id and safe serialization",()=>{
  let points=[];for(let i=0;i<12;i++)points=addForcePoint(points,source);
  assert.equal(points.length,MAX_FORCE_POINTS);
  assert.deepEqual(points.map(p=>p.id),[1,2,3,4,5,6,7,8]);
  points=updateForcePoint(points,2,{x:0.9,z:0.1,type:"vortex",strength:2.4,enabled:false,id:8});
  assert.equal(points[1].id,2);assert.equal(points[1].enabled,false);assert.equal(points[1].z,0.1);
  points=points.filter(p=>p.id!==3);points=addForcePoint(points,source);
  assert.equal(points.at(-1).id,3);assert.deepEqual(parseForcePoints(serializeForcePoints(points)),points);
});
test("P06 malformed, duplicate, oversized and invalid stored values are rejected or bounded",()=>{
  assert.deepEqual(parseForcePoints("broken"),[]);assert.deepEqual(parseForcePoints(" ".repeat(5000)),[]);assert.deepEqual(parseForcePoints("{}"),[]);
  const points=parseForcePoints(JSON.stringify([{...source,id:1,x:999,z:-5,strength:99,type:"bad"}, {...source,id:1},null,{id:9}]));
  assert.equal(points.length,1);assert.equal(points[0].x,1);assert.equal(points[0].z,0);assert.equal(points[0].strength,3);assert.equal(points[0].type,"repel");
});
test("P06 independent persistent sources superpose and remain active without pointer",()=>{
  const a=new ParticleField(100,"sphere",1,"3d"),b=new ParticleField(100,"sphere",1,"3d");
  const p=addForcePoint([], {...source,type:"wind",radius:1,elevation:90}, {x:0.5,y:0.5,z:0.5});
  const s={...settings,dimension:"3d",spring:0,damping:0};
  a.step(0.05,{...s,forcePoints:p});b.step(0.05,s);
  assert.ok(a.vz.some(v=>v>0));assert.ok(b.vz.every(v=>v===0));
  const opposite={...p[0],id:2,elevation:-90};const c=new ParticleField(100,"sphere",1,"3d");
  c.step(0.05,{...s,forcePoints:[...p,opposite]});assert.ok(c.vz.every(v=>Math.abs(v)<1e-8));
});
test("P06 renderer uses persisted points, excludes disabled fields and hides markers in fullscreen",()=>{
  const {particleRenderer}=load(root+"/renderer.ts"),labels=[];
  const ctx=new Proxy({}, {set(t,k,v){t[k]=v;return true;},get(t,k){return t[k]??((...args)=>{if(k==="fillText")labels.push(args[0]);});}});
  const canvas={getContext:()=>ctx,width:320,height:320,dataset:{}},r=particleRenderer(canvas);
  const p=addForcePoint(addForcePoint([],source),source);p[1].enabled=false;
  const frame={width:320,height:320,pixelRatio:1,delta:0,elapsed:0,values:{shape:"sphere",count:1000,dimension:"3d",renderBackend:"canvas",speed:0,spring:8,damping:4,force:1,radius:0.2,size:1,forcePoints:serializeForcePoints(p)}};
  try{r.draw(frame);assert.equal(canvas.dataset.forcePointCount,"2");assert.equal(canvas.dataset.activeForcePointCount,"1");assert.deepEqual(labels,["F1","F2"]);
    labels.length=0;r.draw({...frame,immersive:true});assert.deepEqual(labels,[]);assert.equal(canvas.dataset.activeForcePointCount,"1");assert.equal(canvas.dataset.forcePointMarkers,"0");
    r.draw({...frame,values:{...frame.values,forcePoints:"[]"}});assert.equal(canvas.dataset.forcePointCount,"0");
  }finally{r.dispose();}
});

const {beginPointGesture,finishPointGesture,worldPoint,MAX_BRUSH_BATCH,MAX_ERASE_BATCH}=load(root+"/tools.ts");
test("P07 brush appends real particles, caps capacity and retains pooled prefix",()=>{
  const f=new ParticleField(1000,"sphere",1,"3d"),x=f.x.slice(),buf=f.x.buffer;
  assert.equal(f.brush({x:0.5,y:0.5,z:0.7},0.2,999,1100,"sphere",0,"3d"),100);
  assert.equal(f.count,1100);assert.equal(f.x.buffer,buf);assert.deepEqual(f.x.slice(0,1000),x);
  assert.ok(f.z.slice(1000).every(z=>z>0.6&&z<0.8));
  assert.equal(f.brush({x:0.5,y:0.5,z:0.5},0.2,128,1100,"sphere",0,"3d"),0);
  assert.equal(f.brush({x:NaN,y:0.5,z:0.5},0.2,64,30000,"sphere",0,"3d"),0);
  assert.equal(MAX_BRUSH_BATCH,128);
});
test("P07 erase compacts real XYZ/velocity data, preserves pool and never drops below one",()=>{
  const f=new ParticleField(300,"sphere",1,"3d"),buffer=f.x.buffer;
  for(let i=0;i<300;i++){f.x[i]=i<290?0.5:0.9;f.y[i]=0.5;f.z[i]=0.5;f.vx[i]=i/300;}
  assert.equal(f.erase({x:0.5,y:0.5,z:0.5},0.1,"3d"),MAX_ERASE_BATCH);
  assert.equal(f.count,44);assert.equal(f.x.buffer,buffer);assert.ok(Math.abs(f.vx[0]-256/300)<1e-6);
  f.erase({x:0.5,y:0.5,z:0.5},1,"3d");assert.equal(f.count,1);
});
test("P07 freeze blocks simulation and impulses, thaw and rebuild restore motion",()=>{
  const f=new ParticleField(100,"sphere",1,"3d"),p={x:0.5,y:0.5,z:0.5},s={...settings,dimension:"3d",shape:"cube",centralGravity:3};
  f.freezeAt(p,1,"3d");assert.equal(f.frozenCount,100);const z=f.z.slice(),x=f.x.slice();
  f.explode(p,1,3,"3d");f.step(0.05,s);assert.deepEqual(f.x,x);assert.deepEqual(f.z,z);assert.ok(f.vz.every(v=>v===0));
  f.freezeAt(p,1,"3d");assert.equal(f.frozenCount,0);f.explode(p,1,3,"3d");assert.ok(f.vz.some(v=>Math.abs(v)>0.1));
  f.freezeAt(p,1,"3d");f.resize(50,"sphere",0,"3d");assert.equal(f.frozenCount,50);
  f.snap("cube",0,"3d");assert.equal(f.frozenCount,0);assert.ok(f.vx.every(v=>v===0));
});
test("P07 explosion and distortion affect XYZ locally without moving frozen particles",()=>{
  const f=new ParticleField(3,"sphere",1,"3d");
  f.x.set([0.6,0.6,0.9]);f.y.set([0.5,0.5,0.9]);f.z.set([0.6,0.8,0.9]);
  const p={x:0.5,y:0.5,z:0.5};f.explode(p,0.25,2,"3d");
  assert.ok(f.vx[0]>0&&f.vz[0]>0);assert.equal(f.vx[1],0);assert.equal(f.vx[2],0);
  f.distort(p,{x:0.05,y:0,z:0.05},0.25,2,"3d");assert.ok(f.x[0]>0.6&&f.z[0]>0.6);assert.ok(Math.abs(f.z[1]-0.8)<1e-6);
});
test("P07 ray-plane inverse works at nonzero depth; marker drag preserves camera depth and slot",()=>{
  const camera={...DEFAULT_CAMERA,yaw:45,pitch:30,zoom:1.3,panX:0.1},p=worldPoint(0.6,0.4,"3d",640,480,camera,0.2),q=projectPoint(p,"3d",640,480,camera);
  assert.ok(Math.abs(q.x-0.6)<1e-8&&Math.abs(q.y-0.4)<1e-8&&Math.abs(q.depth-0.2)<1e-8);
  const points=addForcePoint([],source,p),g=beginPointGesture(points,q.x,q.y,"3d",640,480,camera,0);
  assert.equal(g.id,1);const next=finishPointGesture(points,g,q.x+0.05,q.y+0.04,"3d",640,480,camera,source);
  assert.equal(next.length,1);assert.equal(next[0].id,1);assert.ok(Math.abs(projectPoint(next[0],"3d",640,480,camera).depth-q.depth)<1e-8);
  const empty=beginPointGesture([],0.5,0.5,"3d",640,480,camera,0);assert.equal(finishPointGesture([],empty,0.5,0.5,"3d",640,480,camera,source).length,1);
});
test("P07 actual renderer edits population, commits point only on release and cancels pending gesture",()=>{
  const {particleRenderer}=load(root+"/renderer.ts"),ctx=new Proxy({}, {set(t,k,v){t[k]=v;return true;},get(t,k){return t[k]??(()=>{});}});
  const canvas={getContext:()=>ctx,width:320,height:320,dataset:{}},r=particleRenderer(canvas);
  const values={shape:"sphere",count:1000,dimension:"2d",renderBackend:"canvas",speed:0,spring:8,damping:4,force:1,radius:0.5,size:1,interactionTool:"brush",brushAmount:64,forcePoints:"[]"};
  const frame={width:320,height:320,pixelRatio:1,delta:0,elapsed:0,values,updateValues:patch=>Object.assign(values,patch)};
  const tap=(x=0.5,y=0.5)=>{r.pointer({x,y,dx:0,dy:0,active:true});r.pointer({x,y,dx:0,dy:0,active:false});r.draw(frame);};
  try{
    r.draw(frame);tap();assert.equal(canvas.dataset.particleCount,"1064");r.draw(frame);assert.equal(canvas.dataset.particleCount,"1064");
    values.interactionTool="erase";r.draw(frame);tap();assert.ok(Number(canvas.dataset.particleCount)<1064);
    values.interactionTool="force-point";r.draw(frame);
    r.pointer({x:0.5,y:0.5,dx:0,dy:0,active:true});r.draw(frame);assert.equal(canvas.dataset.forcePointCount,"0");
    r.cancelInteraction();r.draw(frame);assert.equal(values.forcePoints,"[]");
    tap();assert.equal(parseForcePoints(values.forcePoints).length,1);
    r.pointer({x:0.5,y:0.5,dx:0,dy:0,active:true});r.pointer({x:0.7,y:0.6,dx:0.2,dy:0.1,active:true});r.pointer({x:0.7,y:0.6,dx:0,dy:0,active:false});r.draw(frame);
    assert.equal(parseForcePoints(values.forcePoints).length,1);assert.equal(parseForcePoints(values.forcePoints)[0].x,0.7);
  }finally{r.dispose();}
});

const {ParticleQuality,rasterSize}=load(root+"/quality.ts");
test("P08 adaptive raster resolution has hysteresis, manual overrides and stable pause",()=>{
  const q=new ParticleQuality();
  for(let i=0;i<11;i++)assert.equal(q.update("auto",0.04,30),1);
  assert.equal(q.update("auto",0.04,30),0.8);
  for(let i=0;i<12;i++)q.update("auto",0.04,30);
  assert.equal(q.update("auto",0,0),0.65);
  for(let i=0;i<89;i++)assert.equal(q.update("auto",0.016,5),0.65);
  assert.equal(q.update("auto",0.016,5),0.8);
  assert.equal(q.update("high",0.05,50),1);
  assert.equal(q.update("low",0,0),0.65);
  assert.deepEqual(rasterSize(1920,1080,0.65),{width:1248,height:702});
  assert.deepEqual(rasterSize(1,1,0.65),{width:1,height:1});
});
test("P08 edited population and clean immersive guides survive viewport changes",()=>{
  const {particleRenderer}=load(root+"/renderer.ts"),fills=[];
  const ctx=new Proxy({}, {set(t,k,v){t[k]=v;return true;},get(t,k){return t[k]??((...a)=>{if(k==="fillRect")fills.push(t.fillStyle);});}});
  const canvas={getContext:()=>ctx,width:320,height:320,dataset:{}},r=particleRenderer(canvas);
  const values={shape:"sphere",count:1000,dimension:"2d",renderBackend:"canvas",speed:0,spring:8,damping:4,force:1,radius:0.5,size:1,interactionTool:"brush",brushAmount:64,trail:true,forcePoints:serializeForcePoints(addForcePoint([],source))};
  const frame={width:320,height:320,pixelRatio:1,delta:0,elapsed:0,values};
  try{
    r.draw(frame);r.pointer({x:0.5,y:0.5,dx:0,dy:0,active:true});r.pointer({x:0.5,y:0.5,dx:0,dy:0,active:false});r.draw(frame);
    assert.equal(canvas.dataset.particleCount,"1064");const background=fills.at(-1);
    r.draw({...frame,width:800,height:500,immersive:true,delta:1/60});
    assert.equal(canvas.dataset.particleCount,"1064");assert.equal(canvas.dataset.forcePointMarkers,"0");assert.equal(fills.at(-1),background);
    r.draw(frame);assert.equal(canvas.dataset.particleCount,"1064");assert.equal(canvas.dataset.forcePointMarkers,"1");
  }finally{r.dispose();}
});
test("P08 cached field configuration updates when source array or dimension changes",()=>{
  const f=new ParticleField(100,"sphere",1,"3d");
  const p=[{...source,type:"wind",radius:1,elevation:90}],s={...settings,dimension:"3d",spring:0,damping:0,forcePoints:p};
  f.step(0.05,s);const velocity=f.vz[0];assert.ok(velocity>0);
  f.step(0.05,{...s,forcePoints:[{...p[0],elevation:-90}]});assert.ok(f.vz[0]<velocity);
  f.snap("sphere",0,"2d");f.step(0.05,{...s,dimension:"2d"});assert.ok(f.vz.every(v=>v===0));
});
test("P08 30k XYZ eight-field stress and repeated edits use fixed backing memory",t=>{
  const f=new ParticleField(MAX_PARTICLES,"cube",1,"3d"),buffers=[f.x.buffer,f.y.buffer,f.z.buffer,f.vx.buffer,f.vy.buffer,f.vz.buffer];
  const points=Array.from({length:8},(_,i)=>({...source,type:FORCE_TYPES[i%6],strength:3,radius:1}));
  const start=performance.now();
  for(let i=0;i<24;i++){
    f.step(1/60,{...settings,dimension:"3d",shape:"cube",forcePoints:points});
    f.erase({x:0.5,y:0.5,z:0.5},0.9,"3d");
    f.brush({x:0.5,y:0.5,z:0.5},0.2,128,MAX_PARTICLES,"cube",0,"3d");
    assert.ok(f.count>=1&&f.count<=MAX_PARTICLES);
  }
  [f.x,f.y,f.z,f.vx,f.vy,f.vz].forEach((a,i)=>{assert.equal(a.buffer,buffers[i]);assert.ok(a.every(Number.isFinite));});
  t.diagnostic("CPU-only stress elapsed ms (CI host, not device FPS): "+Math.round(performance.now()-start));
});
