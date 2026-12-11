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
function box(type,payload){
  const data=Buffer.alloc(8+payload.length);data.writeUInt32BE(data.length,0);data.write(type,4,4,"ascii");Buffer.from(payload).copy(data,8);return data;
}
const validMp4=Buffer.concat([box("ftyp",Buffer.from("isom0000")),box("moov",Buffer.from("meta")),box("mdat",Buffer.from("frames"))]);
const {isMp4,MP4_FORMATS}=load("export");
test("only native MP4 is negotiated, H.264 preferred, WebM rejected",()=>{
  assert.equal(videoFormat(()=>true),MP4_FORMATS[0]);
  assert.equal(videoFormat(t=>t==="video/mp4"),"video/mp4");
  assert.equal(videoFormat(t=>t.includes("webm")),undefined);
  assert.equal(videoFormat(()=>false),undefined);
  assert.equal(extension("video/mp4;codecs=avc1"),"mp4");
  assert.throws(()=>extension("video/webm;codecs=vp8"),/not-mp4/);
  assert.match(exportName("a/b","mp4"),/^nowheredev-a-b-.*\.mp4$/);
});
test("MP4 structural validation accepts ordinary/fragmented containers and rejects mislabeled or incomplete blobs",async()=>{
  assert.equal(await isMp4(new Blob([validMp4],{type:"video/mp4"})),true);
  assert.equal(await isMp4(new Blob([box("ftyp",Buffer.from("isom0000")),box("moov",Buffer.from("meta")),box("moof",Buffer.from("frag")),box("mdat",Buffer.from("frames"))])),true);
  assert.equal(await isMp4(new Blob([Buffer.alloc(40,0x1a)],{type:"video/mp4"})),false);
  assert.equal(await isMp4(new Blob([validMp4.subarray(0,validMp4.length-1)])),false);
  assert.equal(await isMp4(new Blob([box("ftyp",Buffer.from("isom0000")),box("moov",Buffer.from("meta"))])),false);
});
test("PNG export resolves actual blob and rejects missing data",async()=>{
  const blob=new Blob(["png"],{type:"image/png"});
  assert.equal(await pngBlob({toBlob(cb,mime){assert.equal(mime,"image/png");cb(blob);}}),blob);
  await assert.rejects(()=>pngBlob({toBlob(cb){cb(null);}}),/png-empty/);
});
function mock(support=m=>m.startsWith("video/mp4"),rejectFirst=false){
  let instance,stopped=0,created=0,captured=0;
  const old=globalThis.MediaRecorder;
  globalThis.MediaRecorder=class{
    static isTypeSupported(m){return support(m);}
    constructor(stream,options){created++;if(rejectFirst&&created===1)throw Error("encoder");this.stream=stream;this.mimeType=options.mimeType;this.state="inactive";instance=this;}
    start(){this.state="recording";}
    stop(){this.state="inactive";this.onstop?.();}
  };
  const canvas={captureStream(fps){captured++;assert.equal(fps,30);return {getTracks:()=>[{stop:()=>stopped++}]};}};
  return {canvas,get instance(){return instance;},get stopped(){return stopped;},get captured(){return captured;},restore(){if(old===undefined)delete globalThis.MediaRecorder;else globalThis.MediaRecorder=old;}};
}
test("native recording stop yields validated MP4 and releases track exactly once",async()=>{
  const m=mock();let errors=0;
  try{
    assert.equal(canRecord(m.canvas),true);
    let session;const result=new Promise(resolve=>{session=recordCanvas(m.canvas,resolve,()=>errors++);});
    m.instance.ondataavailable({data:new Blob([validMp4])});
    session.stop();const blob=await result;session.cancel();
    assert.equal(blob.size,validMp4.length);assert.equal(blob.type,"video/mp4");assert.equal(errors,0);assert.equal(m.stopped,1);
  }finally{m.restore();}
});
test("WebM-only browsers cannot capture and MP4 constructor can fall back to another MP4 option",async()=>{
  const unsupported=mock(m=>m.includes("webm"));
  try{assert.equal(canRecord(unsupported.canvas),false);assert.throws(()=>recordCanvas(unsupported.canvas,()=>{},()=>{}),/unsupported-mp4/);assert.equal(unsupported.captured,0);}
  finally{unsupported.restore();}
  const m=mock(undefined,true);
  try{const session=recordCanvas(m.canvas,()=>{},()=>{});assert.equal(m.instance.mimeType,MP4_FORMATS[1]);session.cancel();assert.equal(m.stopped,1);}
  finally{m.restore();}
});
test("mislabeled recording rejected and cancellation during async validation suppresses download",async()=>{
  const m=mock();let results=0;
  try{
    let session;const rejected=new Promise(resolve=>{session=recordCanvas(m.canvas,()=>results++,resolve);});
    m.instance.ondataavailable({data:new Blob([Buffer.alloc(40,0x1a)])});session.stop();await rejected;
    assert.equal(results,0);
    const second=recordCanvas(m.canvas,()=>results++,()=>results++);
    m.instance.ondataavailable({data:new Blob([validMp4])});second.stop();second.cancel();
    await new Promise(resolve=>setImmediate(resolve));assert.equal(results,0);assert.equal(m.stopped,2);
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
