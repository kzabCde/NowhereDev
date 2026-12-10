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
const {spectrumBands,demoSignal,FFT_SIZE,MAX_AUDIO_BYTES,audioSchema}=load(root+"/experiments/audio/model.ts");
const {AudioSource}=load(root+"/experiments/audio/source.ts");
const {GravityWorld,makeBody,collide,walls,roomCoordinates,gravitySchema}=load(root+"/experiments/gravity/model.ts");
const {normalizeValues}=load(root+"/core/parameters.ts");
const {experiments}=load(root+"/registry.ts");
const settings={gravity:1.4,restitution:0.75,friction:0.3,drag:0.1};
test("spectrum aggregation remains bounded for silence, full input and empty data",()=>{
  assert.deepEqual(spectrumBands(new Uint8Array(1024),64,3),Array(64).fill(0));
  assert.deepEqual(spectrumBands(new Uint8Array(1024).fill(255),128,3),Array(128).fill(1));
  assert.deepEqual(spectrumBands([],16,1),Array(16).fill(0));
});
test("silent demo signal changes with time and provides valid waveform and spectrum",()=>{
  const f=new Uint8Array(FFT_SIZE/2),w=new Uint8Array(FFT_SIZE);
  demoSignal(0,f,w);const old=f.slice(),oldWave=w.slice();
  demoSignal(1,f,w);assert.notDeepEqual(old,f);assert.notDeepEqual(oldWave,w);
  assert.ok(w.some(v=>v>128)&&w.some(v=>v<128));
});
test("equal-mass elastic collision exchanges normal velocities",()=>{
  const a=makeBody(0.45,0.5,0.06,1,0),b=makeBody(0.55,0.5,0.06,-1,0);
  assert.equal(collide(a,b,1,0),true);
  assert.ok(Math.abs(a.vx+1)<1e-9&&Math.abs(b.vx-1)<1e-9);
});
test("inelastic collision dissipates energy and friction reduces tangential motion",()=>{
  const a=makeBody(0.45,0.5,0.06,1,0.8),b=makeBody(0.55,0.5,0.06,-1,-0.8);
  collide(a,b,0,1);
  assert.ok(Math.abs(a.vx-b.vx)<1e-9);
  assert.ok(Math.abs(a.vy-b.vy)<1.6);
});
test("walls bounce and apply tangential friction",()=>{
  const b=makeBody(0.5,0.95,0.03,1,2);b.y=1;
  walls(b,{...settings,restitution:0.5,friction:1});
  assert.equal(b.y,0.97);assert.equal(b.vy,-1);assert.equal(b.vx,0.75);
});
test("fixed timestep produces equivalent states for equal elapsed time",()=>{
  const a=new GravityWorld(),b=new GravityWorld();a.seed();b.seed();
  for(let i=0;i<120;i++)a.advance(1/120,settings);
  for(let i=0;i<60;i++)b.advance(1/60,settings);
  assert.deepEqual(a.bodies,b.bodies);
});
test("world caps bodies, remains finite, and handles reverse gravity",()=>{
  const world=new GravityWorld();
  for(let i=0;i<160;i++)world.spawn((i%10)/10,Math.floor(i/10)%10/10,0.02,0,0,100);
  assert.equal(world.bodies.length,100);
  for(let i=0;i<90;i++)world.advance(1/60,{...settings,gravity:i%2?3:-2});
  for(const b of world.bodies)assert.ok([b.x,b.y,b.vx,b.vy].every(Number.isFinite)&&b.x>=b.r-1e-8&&b.x<=1-b.r+1e-8&&b.y>=b.r-1e-8&&b.y<=1-b.r+1e-8);
  world.trim(10);assert.equal(world.bodies.length,10);
  const single=new GravityWorld();single.spawn(0.5,0.5,0.03,0,0,10);
  single.advance(0.05,{...settings,gravity:-2});assert.ok(single.bodies[0].y<0.5);
});
test("room coordinates preserve square simulation and schemas clamp values",()=>{
  assert.deepEqual(roomCoordinates(0.5,0.5,800,400),[0.5,0.5]);
  assert.deepEqual(roomCoordinates(0,0,800,400),[0,0]);
  assert.equal(normalizeValues(gravitySchema,{limit:10000}).limit,100);
  assert.equal(normalizeValues(audioSchema,{smoothing:5}).smoothing,0.95);
  for(const slug of ["fluid","formula","typography","particles","audio","gravity"])assert.equal(experiments.find(e=>e.slug===slug).status,"ready");
});
test("microphone permission resolving after Stop releases tracks and never connects output",async()=>{
  const prev=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  let resolveStream,stopped=0,closed=0,connections=0;
  const stream={getTracks:()=>[{stop:()=>stopped++}]};
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{mediaDevices:{getUserMedia:()=>new Promise(resolve=>{resolveStream=resolve;})}}});
  globalThis.AudioContext=class{
    state="running";createAnalyser(){return {disconnect(){},connect(){connections++;}};}
    resume(){return Promise.resolve();}
    close(){closed++;this.state="closed";return Promise.resolve();}
    createMediaStreamSource(){return {connect(){connections++;},disconnect(){}};}
  };
  try{
    const source=new AudioSource();const pending=source.startMicrophone();
    source.stop();resolveStream(stream);
    assert.equal(await pending,false);assert.equal(stopped,1);assert.equal(closed,1);assert.equal(connections,0);assert.equal(source.mode,"demo");
  }finally{delete globalThis.AudioContext;if(prev)Object.defineProperty(globalThis,"navigator",prev);else delete globalThis.navigator;}
});
test("microphone analysis is not connected to speakers and stop releases tracks",async()=>{
  const prev=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  let stopped=0,closed=0,nodeConnections=0,analyserConnections=0;
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop:()=>stopped++}]})}}});
  globalThis.AudioContext=class{
    state="running";createAnalyser(){return {disconnect(){},connect(){analyserConnections++;},getByteFrequencyData(a){a.fill(17);},getByteTimeDomainData(a){a.fill(128);}};}
    resume(){return Promise.resolve();}
    close(){closed++;this.state="closed";return Promise.resolve();}
    createMediaStreamSource(){return {connect(){nodeConnections++;},disconnect(){}};}
  };
  try{
    const source=new AudioSource();assert.equal(await source.startMicrophone(),true);
    const f=new Uint8Array(4),w=new Uint8Array(4);
    assert.equal(source.read(f,w,0.75),true);assert.deepEqual([...f],[17,17,17,17]);
    assert.equal(nodeConnections,1);assert.equal(analyserConnections,0);
    source.stop();assert.equal(stopped,1);assert.equal(closed,1);assert.equal(source.read(f,w,0.75),false);
    await assert.rejects(()=>source.startFile({size:MAX_AUDIO_BYTES+1}),/invalid-file/);
  }finally{delete globalThis.AudioContext;if(prev)Object.defineProperty(globalThis,"navigator",prev);else delete globalThis.navigator;}
});
