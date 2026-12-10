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
    for(let i=0;i<x.length;i++)for(const key of Object.keys(x[i]))assert.ok(Math.abs(x[i][key]-y[i][key])<1e-7,key);
  }finally{a.dispose();b.dispose();}
  const w=new GravityWorld();
  try{w.spawn(0.5,0.5,0.03,0,0,10);w.advance(0.05,{...free,gravity:-2});assert.ok(w.bodies[0].y<0.5);}
  finally{w.dispose();}
});
test("manual capacity, trimming and extreme inputs remain bounded with dense contacts",()=>{
  const w=new GravityWorld();
  try{
    const oldest=w.spawn(0.5,0.5,0.02,0,0,MAX_BODIES).id;
    for(let i=0;i<160;i++)w.spawn((i%10)/10,Math.floor(i/10)%10/10,0.02,0,0,MAX_BODIES);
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
