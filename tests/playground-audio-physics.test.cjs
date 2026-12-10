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
const {roomCoordinates,gravitySchema}=load(root+"/experiments/gravity/model.ts");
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
