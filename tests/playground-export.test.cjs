const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
function load(name){
  const source=fs.readFileSync(path.join(__dirname,"../features/playground/core",name+".ts"),"utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}});
  const mod={exports:{}};new Function("exports","module",outputText)(mod.exports,mod);return mod.exports;
}
const {videoFormat,extension,exportName,pngBlob,recordCanvas,canRecord,MAX_RECORDING_BYTES}=load("export");
const {canvasSize,frameInterval,MAX_PIXELS}=load("runtime");
test("video format negotiation and filename extensions are truthful",()=>{
  assert.equal(videoFormat(t=>t.includes("vp8")),"video/webm;codecs=vp8");
  assert.equal(videoFormat(t=>t==="video/mp4"),"video/mp4");
  assert.equal(videoFormat(()=>false),undefined);
  assert.equal(extension("video/mp4"),"mp4");assert.equal(extension("video/webm;codecs=vp8"),"webm");
  assert.match(exportName("a/b","png"),/^nowheredev-a-b-.*\.png$/);
});
test("PNG export resolves actual blob and rejects missing data",async()=>{
  const blob=new Blob(["png"],{type:"image/png"});
  assert.equal(await pngBlob({toBlob(cb,mime){assert.equal(mime,"image/png");cb(blob);}}),blob);
  await assert.rejects(()=>pngBlob({toBlob(cb){cb(null);}}),/png-empty/);
});
function mock(){
  let instance,stopped=0;
  const old=globalThis.MediaRecorder;
  globalThis.MediaRecorder=class{
    static isTypeSupported(m){return m.includes("vp8");}
    constructor(stream,options){this.stream=stream;this.mimeType=options.mimeType;this.state="inactive";instance=this;}
    start(){this.state="recording";}
    stop(){this.state="inactive";this.onstop?.();}
  };
  const canvas={captureStream(fps){assert.equal(fps,30);return {getTracks:()=>[{stop:()=>stopped++}]};}};
  return {canvas,get instance(){return instance;},get stopped(){return stopped;},restore(){if(old===undefined)delete globalThis.MediaRecorder;else globalThis.MediaRecorder=old;}};
}
test("recording stop creates video blob and releases video track exactly once",()=>{
  const m=mock();let result,errors=0;
  try{
    assert.equal(canRecord(m.canvas),true);
    const session=recordCanvas(m.canvas,b=>result=b,()=>errors++);
    m.instance.ondataavailable({data:new Blob(["frames"])});
    session.stop();session.cancel();
    assert.equal(result.size,6);assert.match(result.type,/video\/webm/);assert.equal(errors,0);assert.equal(m.stopped,1);
  }finally{m.restore();}
});
test("cancel discards recording and byte limit fails safely",()=>{
  const m=mock();let results=0,errors=0;
  try{
    const first=recordCanvas(m.canvas,()=>results++,()=>errors++);first.cancel();
    assert.equal(results,0);assert.equal(m.stopped,1);
    const second=recordCanvas(m.canvas,()=>results++,()=>errors++);
    m.instance.ondataavailable({data:{size:MAX_RECORDING_BYTES+1}});
    second.cancel();assert.equal(results,0);assert.equal(errors,1);assert.equal(m.stopped,2);
  }finally{m.restore();}
});
test("extreme aspect ratio cannot exceed backing dimension or pixel budget",()=>{
  for(const [w,h] of [[1e6,1],[1,1e6],[10000,10000],[400,300]]){
    const s=canvasSize(w,h,4);
    assert.ok(s.backingWidth<=4096&&s.backingHeight<=4096);
    assert.ok(s.backingWidth*s.backingHeight<=MAX_PIXELS);
  }
  assert.equal(frameInterval("fluid"),1000/30);assert.equal(frameInterval("shader"),1000/30);assert.equal(frameInterval("neural"),1000/30);assert.equal(frameInterval("gravity"),0);
});
