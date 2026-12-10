const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const cache=new Map();
function load(filename){
  filename=path.resolve(filename);if(cache.has(filename))return cache.get(filename).exports;
  const mod={exports:{}};cache.set(filename,mod);
  const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(filename,"utf8"),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}});
  assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,filename);
  new Function("exports","module","require",outputText)(mod.exports,mod,name=>name.startsWith(".")?load(path.resolve(path.dirname(filename),name+".ts")):require(name));
  return mod.exports;
}
const root=path.resolve(__dirname,"../features/playground/experiments/gravity");
const {GravityWorld}=load(root+"/physics.ts");
const {DEFAULT_GRAVITY,FIXED_STEP,MAX_BODIES}=load(root+"/model.ts");
const free={gravity:0,restitution:1,friction:0,drag:0};
function run(world,seconds,settings=free){
  for(let i=0;i<Math.round(seconds/FIXED_STEP);i++)world.advance(FIXED_STEP,settings);
}
test("Matter.js integration creates actual dynamic bodies in a fixed normalized room",()=>{
  const w=new GravityWorld();w.seed();
  try{
    assert.equal(require("matter-js").version,"0.20.0");assert.equal(w.count,8);
    const before=w.bodies;w.advance(0,DEFAULT_GRAVITY);assert.deepEqual(w.bodies,before);
    run(w,0.2,DEFAULT_GRAVITY);
    assert.ok(w.bodies[0].y>before[0].y);assert.equal(w.count,8);
    assert.equal(w.bodies[0].id,before[0].id);
  }finally{w.dispose();}
});
test("wall collision emits start/end transitions and reverses velocity",()=>{
  const w=new GravityWorld();w.configure(free);
  try{
    const {id}=w.spawn(0.5,0.8,0.03,0,1,10);
    run(w,0.3);
    assert.ok(w.bodies[0].vy<0);
    const e=w.drainCollisions();
    assert.ok(e.some(x=>x.phase==="start"&&x.kind==="wall"&&(x.a===id||x.b===id)&&x.impact>0.5));
    assert.ok(e.some(x=>x.phase==="end"&&x.kind==="wall"));
    assert.deepEqual(w.drainCollisions(),[]);
    assert.equal(w.count,1,"G01 must never multiply bodies");
  }finally{w.dispose();}
});
test("body collision transfers momentum, reports body pair and dissipates energy at low restitution",()=>{
  function collide(restitution){
    const w=new GravityWorld(),settings={...free,restitution};w.configure(settings);
    try{
      const a=w.spawn(0.35,0.5,0.04,1,0,10).id;
      const b=w.spawn(0.65,0.5,0.04,-1,0,10).id;
      run(w,0.25,settings);
      assert.ok(w.drainCollisions().some(e=>e.phase==="start"&&e.kind==="body"&&[e.a,e.b].includes(a)&&[e.a,e.b].includes(b)));
      return w.bodies;
    }finally{w.dispose();}
  }
  const elastic=collide(1),inelastic=collide(0);
  assert.ok(elastic[0].vx<0&&elastic[1].vx>0);
  const speed=bodies=>bodies.reduce((sum,b)=>sum+b.vx*b.vx+b.vy*b.vy,0);
  assert.ok(speed(inelastic)<speed(elastic));
});
test("contact friction reduces tangential travel on the floor",()=>{
  function slide(friction){
    const w=new GravityWorld(),settings={gravity:1.4,restitution:0,friction,drag:0};w.configure(settings);
    try{w.spawn(0.25,0.96,0.04,0.5,0,10);run(w,0.3,settings);return w.bodies[0].x;}
    finally{w.dispose();}
  }
  assert.ok(slide(1)<slide(0));
});
test("fixed timestep independent of frame grouping and reverse gravity",()=>{
  const a=new GravityWorld(),b=new GravityWorld();a.seed();b.seed();
  try{
    for(let i=0;i<120;i++)a.advance(1/120,DEFAULT_GRAVITY);
    for(let i=0;i<60;i++)b.advance(1/60,DEFAULT_GRAVITY);
    const state=w=>w.bodies.map(({id,...body})=>body);
    const x=state(a),y=state(b);
    for(let i=0;i<x.length;i++)for(const key of Object.keys(x[i])){if(typeof x[i][key]==="number")assert.ok(Math.abs(x[i][key]-y[i][key])<1e-7,key);else assert.equal(x[i][key],y[i][key],key);}
  }finally{a.dispose();b.dispose();}
  const w=new GravityWorld();
  try{w.spawn(0.5,0.5,0.03,0,0,10);w.advance(0.05,{...free,gravity:-2});assert.ok(w.bodies[0].y<0.5);}
  finally{w.dispose();}
});
test("manual capacity, trimming and extreme inputs remain bounded with dense contacts",()=>{
  const w=new GravityWorld();
  try{
    const oldest=w.spawn(0.5,0.5,0.02,0,0,MAX_BODIES).id;
    for(let i=0;i<MAX_BODIES+60;i++)w.spawn((i%10)/10,Math.floor(i/10)%10/10,0.02,0,0,MAX_BODIES);
    assert.equal(w.count,MAX_BODIES);assert.ok(!w.bodies.some(b=>b.id===oldest));
    for(let i=0;i<90;i++)w.advance(1/60,{...DEFAULT_GRAVITY,gravity:i%2?3:-2});
    for(const b of w.bodies)assert.ok([b.x,b.y,b.vx,b.vy,b.angle].every(Number.isFinite)&&b.x>=0&&b.x<=1&&b.y>=0&&b.y<=1&&Math.abs(b.vx)<=4.00001&&Math.abs(b.vy)<=4.00001);
    assert.ok(w.drainCollisions().length<=512);w.trim(10);assert.equal(w.count,10);
    w.spawn(NaN,Infinity,NaN,Infinity,NaN,10);
    assert.ok(w.bodies.every(b=>[b.x,b.y,b.r,b.vx,b.vy].every(Number.isFinite)));
  }finally{w.dispose();}
});
test("resting contacts do not emit collisionStart every fixed step",()=>{
  const w=new GravityWorld(),settings={...DEFAULT_GRAVITY,restitution:0};w.configure(settings);
  try{
    w.spawn(0.5,0.8,0.03,0,0,10);run(w,1.5,settings);w.drainCollisions();
    run(w,0.5,settings);
    assert.ok(w.drainCollisions().filter(e=>e.phase==="start").length<10);
    assert.equal(w.count,1);
  }finally{w.dispose();}
});
test("seed and disposal remove dynamic bodies, pending events and prevent future updates",()=>{
  const w=new GravityWorld();w.seed();w.spawn(0.5,0.5,0.04,1,0,100);
  w.seed();assert.equal(w.count,8);assert.deepEqual(w.drainCollisions(),[]);
  w.dispose();w.dispose();w.seed();w.advance(0.05,free);
  assert.equal(w.spawn(0.5,0.5,0.04,1,0,100),null);assert.equal(w.count,0);assert.deepEqual(w.drainCollisions(),[]);
});


const {DEFAULT_MULTIPLICATION,multiplicationSettings,multiplicationFromValues,gravitySchema}=load(root+"/model.ts");
const {normalizeValues}=load(path.resolve(root,"../../core/parameters.ts"));
const enabled={...DEFAULT_MULTIPLICATION,enabled:true,cooldown:0.3,limit:60};
function wallTrial(overrides={},random=()=>0){
  const w=new GravityWorld(random);w.configure(free);
  w.configureMultiplication({...enabled,...overrides});
  const parent=w.spawn(0.5,0.8,0.03,0,1,200).id;
  run(w,0.3);
  return {w,parent};
}
test("G02 old presets default to disabled and new fields clamp safely",()=>{
  const values=normalizeValues(gravitySchema,{limit:60,gravity:1.4});
  assert.equal(values.multiply,false);assert.equal(values.limit,60);
  assert.deepEqual(multiplicationFromValues(values),DEFAULT_MULTIPLICATION);
  assert.equal(multiplicationSettings({enabled:true,limit:9999,amount:999,generationLimit:999,cooldown:0,minimumImpact:0}).limit,200);
  const bad=multiplicationSettings({amount:NaN,chance:Infinity,trigger:"invalid",childScale:-1});
  assert.equal(bad.amount,1);assert.equal(bad.chance,100);assert.equal(bad.trigger,"wall");assert.equal(bad.childScale,0.5);
});
test("G02 real wall collision creates requested children while retaining parent and generation",()=>{
  const {w,parent}=wallTrial({amount:3,generationLimit:1});
  try{
    assert.equal(w.count,4);assert.equal(w.spawnedCount,3);
    assert.equal(w.bodies.find(b=>b.id===parent).generation,0);
    assert.ok(w.bodies.filter(b=>b.id!==parent).every(b=>b.generation===1&&Math.abs(b.r-0.024)<1e-8));
    assert.ok(w.drainCollisions().some(e=>e.phase==="start"&&e.kind==="wall"));
  }finally{w.dispose();}
});
test("G02 chance zero, failed random roll, disabled mode, impact and generation filters prevent births",()=>{
  for(const [rules,random] of [[{chance:0},()=>0],[{chance:25},()=>0.9],[{enabled:false},()=>0],[{minimumImpact:2},()=>0],[{generationLimit:0},()=>0],[{trigger:"body"},()=>0]]){
    const {w}=wallTrial(rules,random);try{assert.equal(w.count,1,JSON.stringify(rules));assert.equal(w.spawnedCount,0);}finally{w.dispose();}
  }
  const {w}=wallTrial({chance:25},()=>0.1);try{assert.equal(w.count,2);}finally{w.dispose();}
});
test("G02 body contact triggers one batch, not one per participant",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);w.configureMultiplication({...enabled,trigger:"body",amount:2});
  try{
    const a=w.spawn(0.35,0.5,0.04,1,0,60).id,b=w.spawn(0.65,0.5,0.04,-1,0,60).id;
    run(w,0.25);
    assert.equal(w.count,4);assert.equal(w.spawnedCount,2);
    assert.ok(w.bodies.some(x=>x.id===a)&&w.bodies.some(x=>x.id===b));
  }finally{w.dispose();}
});
test("G02 cooldown blocks repeated wall bounces in simulation time",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);
  w.configureMultiplication({...enabled,cooldown:3,childSpeed:0,generationLimit:1});
  try{
    w.spawn(0.5,0.8,0.03,0,2,60);run(w,0.9);
    const contacts=w.drainCollisions().filter(e=>e.phase==="start"&&e.kind==="wall");
    assert.ok(contacts.length>=2);assert.equal(w.spawnedCount,1);
    assert.equal(w.count,2);
  }finally{w.dispose();}
});
test("G02 generation cap applies through repeated collisions and no historical event replay",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);
  try{
    w.spawn(0.5,0.8,0.03,0,1,60);run(w,0.3);
    assert.equal(w.count,1);
    w.configureMultiplication({...enabled,trigger:"both",generationLimit:1});
    w.advance(0,free);assert.equal(w.count,1);
    run(w,2,free);
    assert.ok(w.spawnedCount>0);assert.ok(w.bodies.every(b=>b.generation<=1));
  }finally{w.dispose();}
});
test("G02 capacity is strict, automatic and manual spawn preserve existing bodies when full",()=>{
  const {w,parent}=wallTrial({amount:5,limit:3});
  try{
    assert.equal(w.count,3);assert.equal(w.spawnedCount,2);
    const ids=w.bodies.map(b=>b.id);
    assert.equal(w.spawn(0.2,0.2,0.02,0,0,200),null);
    run(w,1);assert.deepEqual(w.bodies.map(b=>b.id),ids);assert.ok(ids.includes(parent));
    w.configureMultiplication({...enabled,limit:2});assert.equal(w.count,2);
    w.configureMultiplication({...enabled,enabled:false,limit:2});
    assert.ok(w.spawn(0.2,0.2,0.02,0,0,2));assert.equal(w.count,2);
  }finally{w.dispose();}
});
test("G02 200 hard cap and reset clear generation and counters",()=>{
  const {w}=wallTrial({limit:200,amount:2});
  try{
    assert.equal(w.spawnedCount,2);
    for(let i=0;i<220;i++)w.spawn((i%15)/15,Math.floor(i/15)%15/15,0.015,0,0,9999);
    assert.equal(w.count,200);
    const ids=w.bodies.map(b=>b.id);
    run(w,0.25,{...free,gravity:3});
    assert.equal(w.count,200);assert.deepEqual(w.bodies.map(b=>b.id),ids);
    assert.ok(w.bodies.every(b=>[b.x,b.y,b.vx,b.vy].every(Number.isFinite)));
    w.seed();assert.equal(w.count,8);assert.equal(w.spawnedCount,0);assert.ok(w.bodies.every(b=>b.generation===0));
  }finally{w.dispose();}
});

const {SHAPES,outline,shapeSettings,createShape}=load(root+"/shapes.ts");
test("G03 all nine shapes have real finite Matter geometry and mass",()=>{
  for(const shape of SHAPES){
    const b=createShape(shape,500,500,30,{density:0.001});
    assert.ok(b.mass>0&&Number.isFinite(b.inertia),shape);
    if(shape==="star")assert.equal(b.parts.length,11);
    else if(shape!=="circle")assert.ok(b.vertices.length>=3);
    assert.ok(outline(shape,30).every(p=>Math.hypot(p.x,p.y)<=30.000001));
  }
});
test("G03 density changes mass, spin rotates, rotation lock prevents rotation",()=>{
  const w=new GravityWorld();w.configure(free);
  try{
    w.configureShape({shape:"square",density:1,spin:6});w.spawn(0.3,0.3,0.04,0,0,60);
    w.configureShape({shape:"square",density:2,rotation:false,spin:6});w.spawn(0.7,0.7,0.04,0,0,60);
    const a=w.bodies;assert.ok(Math.abs(a[1].mass/a[0].mass-2)<1e-6);
    run(w,0.2);
    assert.ok(Math.abs(w.bodies[0].angle)>0.5);assert.equal(w.bodies[1].angle,0);
  }finally{w.dispose();}
});
test("G03 selected shape affects new bodies, random and legacy defaults remain bounded",()=>{
  const w=new GravityWorld(()=>0.99);w.configure(free);
  try{
    w.spawn(0.2,0.2,0.04,0,0,60);w.configureShape({shape:"random",randomSize:true});
    w.spawn(0.8,0.8,0.04,0,0,60);
    assert.equal(w.bodies[0].shape,"circle");assert.equal(w.bodies[1].shape,"diamond");
    assert.ok(w.bodies[1].r<0.04&&w.bodies[1].r>=0.02);
    assert.equal(shapeSettings({shape:"invalid",density:99}).shape,"circle");
    assert.equal(shapeSettings({density:99}).density,4);
  }finally{w.dispose();}
});
test("G03 star compound collision uses parent ID and spawns inherited shape only once per contact",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);w.configureShape({shape:"star",density:2});
  w.configureMultiplication({...enabled,amount:1,generationLimit:1});
  try{
    const parent=w.spawn(0.5,0.8,0.04,0,1,60).id;run(w,0.3);
    assert.equal(w.spawnedCount,1);
    const child=w.bodies.find(b=>b.id!==parent);assert.equal(child.shape,"star");assert.equal(child.generation,1);assert.equal(child.density,2);
    assert.ok(w.drainCollisions().some(e=>e.kind==="wall"&&e.phase==="start"&&[e.a,e.b].includes(parent)));
  }finally{w.dispose();}
});
test("G03 child shape may use selected shape instead of parent",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);w.configureMultiplication({...enabled,generationLimit:1});
  try{
    w.spawn(0.5,0.8,0.03,0,1,60);w.configureShape({shape:"triangle",inheritance:"selected"});
    run(w,0.3);assert.equal(w.bodies[0].shape,"circle");assert.equal(w.bodies[1].shape,"triangle");
  }finally{w.dispose();}
});

const {worldSettings,boundaryPoints,insideBoundary,projectInside,gravityVector,DEFAULT_WORLD}=load(root+"/world.ts");
test("G04 all closed boundaries are convex, normalized and project a conservative body radius inside",()=>{
  for(const boundary of ["square","circle","triangle","hexagon"])for(const orientation of [0,35,90,180]){
    const points=boundaryPoints(worldSettings({boundary,orientation}));
    assert.ok(points.length>=3&&points.every(p=>p.x>=-1e-8&&p.x<=1+1e-8&&p.y>=-1e-8&&p.y<=1+1e-8));
    const p=projectInside({x:0,y:1},0.06,points);assert.ok(insideBoundary(p,0.06,points));
  }
  assert.deepEqual(boundaryPoints(worldSettings({boundary:"wrap"})),[]);
});
test("G04 directional gravity and wind use room coordinates with old downward default",()=>{
  assert.deepEqual(gravityVector(1.4,DEFAULT_WORLD),{x:0,y:1.4});
  const w=new GravityWorld();w.configureWorld({direction:90,wind:0.5});
  try{w.spawn(0.5,0.5,0.03,0,0,60);run(w,0.2,{...free,gravity:1});const b=w.bodies[0];assert.ok(b.x>0.52&&Math.abs(b.y-0.5)<1e-6);}
  finally{w.dispose();}
});
test("G04 polygon and circle boundaries have actual Matter wall impacts",()=>{
  for(const boundary of ["circle","triangle","hexagon"]){
    const w=new GravityWorld();w.configure(free);w.configureWorld({boundary});
    try{
      const id=w.spawn(0.5,0.5,0.025,1,0,60).id;run(w,0.6);
      assert.ok(w.drainCollisions().some(e=>e.phase==="start"&&e.kind==="wall"&&[e.a,e.b].includes(id)),boundary);
      assert.ok(insideBoundary(w.bodies[0],0,w.boundaryOutline),boundary);
    }finally{w.dispose();}
  }
});
test("G04 open boundary wraps without wall collision or artificial births",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);w.configureWorld({boundary:"wrap"});w.configureMultiplication({...enabled});
  try{w.spawn(0.9,0.5,0.03,1,0,60);run(w,0.25);assert.ok(w.bodies[0].x<0.3&&w.bodies[0].vx>0.9);assert.equal(w.spawnedCount,0);assert.ok(!w.drainCollisions().some(e=>e.kind==="wall"));}
  finally{w.dispose();}
});
test("G04 real obstacle collisions participate in G02 wall-trigger multiplication",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);w.configureWorld({obstacles:"divider"});w.configureMultiplication({...enabled});
  try{
    const id=w.spawn(0.2,0.5,0.025,1,0,60).id;run(w,0.4);
    assert.equal(w.obstacleOutlines.length,1);
    assert.ok(w.drainCollisions().some(e=>e.kind==="wall"&&e.phase==="start"&&[e.a,e.b].includes(id)));
    assert.ok(w.spawnedCount>0);
  }finally{w.dispose();}
});
test("G04 changing world retains body identity and generation, removes old obstacles and fits centers",()=>{
  const {w}=wallTrial({amount:2});
  try{
    const before=w.bodies.map(b=>({id:b.id,generation:b.generation,shape:b.shape}));
    w.configureWorld({boundary:"triangle",orientation:35,obstacles:"pegs"});assert.equal(w.obstacleOutlines.length,3);
    assert.deepEqual(w.bodies.map(b=>({id:b.id,generation:b.generation,shape:b.shape})),before);
    assert.ok(w.bodies.every(b=>insideBoundary(b,b.r,w.boundaryOutline)));
    w.configureWorld({boundary:"square",obstacles:"none"});assert.equal(w.obstacleOutlines.length,0);
    assert.equal(w.count,before.length);
  }finally{w.dispose();}
});

test("G05 grab moves actual body while paused, release restores dynamics",()=>{
  const w=new GravityWorld();w.configure(free);
  try{w.configureShape({shape:"square"});const id=w.spawn(0.3,0.3,0.04,0,0,60).id;
    assert.equal(w.beginGrab({x:0.3,y:0.3}),true);w.moveGrab({x:0.6,y:0.6});
    assert.ok(Math.abs(w.bodies[0].x-0.6)<1e-8);w.releaseGrab();
    assert.equal(w.launchAt({x:0.6,y:0.6},{x:1,y:0},1),true);run(w,0.1);
    assert.ok(w.bodies[0].x>0.65);assert.equal(w.bodies[0].id,id);
  }finally{w.dispose();}
});
test("G05 freeze holds position, unfreeze resumes and erase removes body",()=>{
  const w=new GravityWorld();w.configure(free);
  try{w.spawn(0.5,0.5,0.03,0,0,60);assert.ok(w.toggleFreeze({x:0.5,y:0.5}));
    run(w,0.2,DEFAULT_GRAVITY);assert.equal(w.bodies[0].y,0.5);assert.equal(w.bodies[0].frozen,true);assert.ok(Number.isFinite(w.bodies[0].mass));
    assert.ok(w.toggleFreeze({x:0.5,y:0.5}));run(w,0.2,DEFAULT_GRAVITY);assert.ok(w.bodies[0].y>0.5);
    assert.ok(w.eraseAt(w.bodies[0]));assert.equal(w.count,0);
  }finally{w.dispose();}
});
test("G05 attract, repel and wind affect velocity only within radius",()=>{
  const w=new GravityWorld();w.configure(free);
  try{w.spawn(0.4,0.5,0.02,0,0,60);w.spawn(0.9,0.9,0.02,0,0,60);
    w.applyToolImpulse({x:0.5,y:0.5},"attract",0.2,1,0.05);assert.ok(w.bodies[0].vx>0);
    w.applyToolImpulse({x:0.5,y:0.5},"repel",0.2,3,0.05);assert.ok(w.bodies[0].vx<0);
    w.applyToolImpulse({x:0.5,y:0.5},"wind",0.2,1,0.05,{x:0,y:1});assert.ok(w.bodies[0].vy>0);assert.equal(w.bodies[1].vx,0);
  }finally{w.dispose();}
});
test("G05 user wall collides, multiplies, erases and reset clears it",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);
  try{assert.ok(w.addWall({x:0.5,y:0.2},{x:0.5,y:0.8},0.02));assert.equal(w.customWallCount,1);
    w.configureMultiplication({...enabled});const id=w.spawn(0.2,0.5,0.025,1,0,60).id;run(w,0.4);
    assert.ok(w.drainCollisions().some(e=>e.kind==="wall"&&e.phase==="start"&&[e.a,e.b].includes(id)));
    assert.ok(w.spawnedCount>0);assert.ok(w.eraseAt({x:0.5,y:0.25}));assert.equal(w.customWallCount,0);
    assert.ok(w.addWall({x:0.8,y:0.2},{x:0.8,y:0.8},0.02));w.seed();assert.equal(w.customWallCount,0);
  }finally{w.dispose();}
});
test("G05 wall cap, invalid placements, world changes and disposal are bounded",()=>{
  const w=new GravityWorld();
  try{assert.equal(w.addWall({x:0,y:0},{x:0.01,y:0},0.02),false);
    for(let i=0;i<30;i++){const y=0.04+i*0.03;w.addWall({x:0.1,y},{x:0.2,y},0.01);}
    assert.equal(w.customWallCount,24);
    w.configureWorld({boundary:"triangle"});assert.ok(w.customWallCount<24);
    w.dispose();assert.equal(w.customWallCount,0);
  }finally{w.dispose();}
});

const {visualSettings,bodyColor,VisualHistory,paintBody,stableTint}=load(root+"/visuals.ts");
const palette={primary:"#ff0000",secondary:"#0000ff",background:"#101315",custom:true};
const body={id:17,x:0.5,y:0.5,vx:0,vy:0,r:0.03,angle:0,angularVelocity:0,generation:0,shape:"circle",mass:1,density:1,frozen:false};
test("G06 legacy visuals remain outline and new settings are bounded",()=>{
  const old=visualSettings(normalizeValues(gravitySchema,{}));assert.equal(old.style,"outline");assert.equal(old.behavior,"alternating");assert.equal(old.trails,false);
  const newSettings=visualSettings({visualStyle:"trail",trailLength:100,glowStrength:999,bodyOpacity:-1});
  assert.equal(newSettings.trails,true);assert.equal(newSettings.trailLength,24);assert.equal(newSettings.glow,16);assert.equal(newSettings.opacity,0.1);
});
test("G06 RGB behavior is stable and derives speed, generation and collisions",()=>{
  assert.equal(bodyColor(body,0,palette,"alternating"),palette.primary);assert.equal(bodyColor(body,1,palette,"alternating"),palette.secondary);
  assert.equal(bodyColor(body,0,palette,"impact",1),palette.secondary);assert.equal(bodyColor(body,0,palette,"impact",2),palette.primary);
  assert.equal(bodyColor({...body,vx:3},0,palette,"speed"),palette.secondary);assert.equal(bodyColor({...body,generation:12},0,palette,"generation"),palette.secondary);
  assert.equal(bodyColor(body,0,palette,"birth"),bodyColor(body,99,palette,"birth"));assert.ok(stableTint(body.id)>=0&&stableTint(body.id)<1);
});
test("G06 trail memory bounded, pause unchanged, wrapping clears path, removal clears state",()=>{
  const h=new VisualHistory();for(let i=0;i<100;i++)h.update([{...body,x:0.1+i*0.003}],[],24,true,true);
  assert.equal(h.path(body.id).length,24);
  h.update([{...body,x:0.41}],[],24,false,true);assert.equal(h.path(body.id).length,24);
  h.update([{...body,x:0.99}],[],24,true,true);assert.equal(h.path(body.id).length,1);
  const event={phase:"start",kind:"wall",a:body.id,b:99,impact:1,normal:{x:1,y:0},time:1};
  h.update([body],[event],12,true,true);assert.equal(h.impact(body.id),1);
  h.update([body],[{...event,phase:"end"}],12,false,false);assert.equal(h.impact(body.id),1);assert.equal(h.path(body.id).length,0);
  h.update([],[],12,true,true);assert.equal(h.impact(body.id),0);
});
test("G06 six visual styles draw actual canvas operations, preserve shape geometry",()=>{
  for(const style of ["outline","solid","neon","gradient","glass","trail"]){
    const calls=[],ctx=new Proxy({}, {set(t,k,v){t[k]=v;calls.push([k,v]);return true;},get(t,k){if(k in t)return t[k];return (...args)=>{calls.push([k,...args]);if(k==="createLinearGradient"||k==="createRadialGradient")return {addColorStop:(...a)=>calls.push(["stop",...a])};};}});
    paintBody(ctx,{...body,shape:"star"},100,100,20,palette.primary,palette,visualSettings({visualStyle:style}));
    assert.equal(calls.filter(c=>c[0]==="lineTo").length,9);assert.ok(calls.some(c=>c[0]==="restore"));
    if(style==="solid"||style==="gradient"||style==="glass"||style==="neon")assert.ok(calls.some(c=>c[0]==="fill"));
    if(style==="gradient")assert.ok(calls.some(c=>c[0]==="createLinearGradient"));
    if(style==="glass")assert.ok(calls.some(c=>c[0]==="createRadialGradient"));
    if(style==="neon")assert.ok(calls.some(c=>c[0]==="shadowBlur"&&c[1]===8));
  }
});

const {gravityScenarios}=load(root+"/modes.ts");
const {TelemetryHistory,MAX_POPULATION_SAMPLES}=load(root+"/telemetry.ts");
test("G07 six scenarios are normalized and retain legacy default",()=>{
  assert.equal(gravityScenarios.length,6);
  const all=gravityScenarios.map(m=>normalizeValues(gravitySchema,m.values));
  assert.equal(all[0].multiply,false);assert.equal(all[1].multiply,true);assert.equal(all[2].centralAttraction,2);assert.equal(all[3].gravity,0);assert.equal(all[4].fragmentation,true);assert.equal(all[5].obstacles,"ramps");
});
test("G07 central attraction accelerates inward without changing identity",()=>{
  const w=new GravityWorld();w.configure(free);w.configureMode(2,false);
  try{const id=w.spawn(0.2,0.5,0.03,0,0,60).id;run(w,0.3);assert.ok(w.bodies[0].x>0.2&&w.bodies[0].vx>0);assert.equal(w.bodies[0].id,id);}
  finally{w.dispose();}
});
test("G07 real impact splits parent into smaller children atomically",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);w.configureMode(0,true);w.configureMultiplication({...enabled,amount:3,childScale:0.6,generationLimit:1});
  try{const id=w.spawn(0.5,0.8,0.06,0,1,60).id;run(w,0.3);assert.equal(w.stats.fragments,1);assert.equal(w.count,3);assert.ok(w.bodies.every(b=>b.id!==id&&b.generation===1&&b.r<0.06));assert.equal(w.stats.spawned,3);assert.ok(w.stats.collisions>0);}
  finally{w.dispose();}
});
test("G07 fragmentation respects minimum radius and capacity",()=>{
  for(const [r,limit] of [[0.015,60],[0.06,1]]){
    const w=new GravityWorld(()=>0);w.configure(free);w.configureMode(0,true);w.configureMultiplication({...enabled,limit,amount:3});
    try{const id=w.spawn(0.5,0.8,r,0,1,limit).id;run(w,0.3);assert.equal(w.count,1);assert.equal(w.bodies[0].id,id);assert.equal(w.stats.fragments,0);}
    finally{w.dispose();}
  }
});
test("G07 real telemetry uses simulated time and bounded history, reset clears counts",()=>{
  const w=new GravityWorld(()=>0);w.configure(free);
  try{w.spawn(0.5,0.8,0.03,0,1,60);run(w,0.3);assert.ok(Math.abs(w.stats.elapsed-0.3)<1e-8);assert.ok(w.stats.collisions>0);
    const h=new TelemetryHistory();let snapshot;
    for(let i=0;i<200;i++)snapshot=h.update(i*1000,1/60,w.bodies,{...w.stats,elapsed:i},60);
    assert.equal(snapshot.history.length,MAX_POPULATION_SAMPLES);assert.equal(snapshot.count,1);assert.equal(snapshot.history.at(-1).time,199);
    w.seed();assert.equal(w.stats.elapsed,0);assert.equal(w.stats.collisions,0);h.clear();
    assert.equal(h.update(0,0,w.bodies,w.stats,60).history.length,1);
  }finally{w.dispose();}
});

const {renderBudget}=load(root+"/visuals.ts");
test("G08 adaptive render budget bounds costly glow and trail draw calls without changing selected style",()=>{
  const v=visualSettings({visualStyle:"neon",glowStrength:16,trailLength:24});
  assert.equal(renderBudget(v,200,"auto",320).visual.glow,0);
  assert.equal(renderBudget(v,200,"auto",320).trailStride,4);
  assert.equal(renderBudget(v,200,"high",320).visual.glow,16);
  assert.equal(renderBudget(v,50,"auto",320).visual.style,"neon");
  assert.equal(v.glow,16);
});
test("G08 mixed compound bodies remain bounded during dense multi-mode simulation",()=>{
  const w=new GravityWorld(()=>0.37);w.configure(free);w.configureWorld({boundary:"hexagon",obstacles:"pegs"});w.configureMultiplication({...enabled,limit:200,trigger:"both",amount:5});w.configureMode(1,true);
  try{
    for(let i=0;i<200;i++){w.configureShape({shape:SHAPES[i%SHAPES.length]});w.spawn(0.22+(i%14)*0.04,0.22+Math.floor(i/14)*0.04,0.015,0.05,0.03,200);}
    assert.ok(w.count>100&&w.count<=200);
    for(let i=0;i<45;i++)w.advance(1/60,DEFAULT_GRAVITY);
    assert.ok(w.count<=200&&w.bodies.every(b=>[b.x,b.y,b.angle,b.vx,b.vy].every(Number.isFinite)));
    assert.ok(w.drainCollisions().length<=512);
    w.seed();assert.equal(w.count,8);assert.equal(w.stats.collisions,0);
  }finally{w.dispose();}
});
test("G08 cancelled interaction releases grabbed body and no queued spawn is replayed",()=>{
  const {gravityRenderer}=load(root+"/renderer.ts"),calls=[];
  const ctx=new Proxy({}, {set(t,k,v){t[k]=v;return true;},get(t,k){if(k in t)return t[k];return (...args)=>{if(k==="fillText")calls.push(String(args[0]));};}});
  const r=gravityRenderer({getContext:()=>ctx});
  const frame={width:320,height:320,pixelRatio:1,elapsed:0,delta:0,values:normalizeValues(gravitySchema,{})};
  try{r.draw(frame);r.pointer({x:0.5,y:0.5,dx:0,dy:0,active:true});r.cancelInteraction();r.draw(frame);assert.equal(calls.at(-1),"8/60 BODIES");
    calls.length=0;r.draw({...frame,immersive:true});assert.equal(calls.length,0);
  }finally{r.dispose();}
});
