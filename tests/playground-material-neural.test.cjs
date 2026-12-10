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
  new Function("exports","module","require",outputText)(mod.exports,mod,name=>load(path.resolve(path.dirname(filename),name+".ts")));
  return mod.exports;
}
const root=path.resolve(__dirname,"../features/playground");
const {shadeSphere,fresnel,materialSchema}=load(root+"/experiments/material/model.ts");
const {materialRenderer}=load(root+"/experiments/material/renderer.ts");
const {NeuralNetwork,generateDataset,neuralSchema,binaryLoss,sigmoid,MAX_EPOCHS,MAX_HISTORY}=load(root+"/experiments/neural/model.ts");
const {createNeuralRenderer}=load(root+"/experiments/neural/renderer.ts");
const {normalizeValues}=load(root+"/core/parameters.ts");
const {experiments}=load(root+"/registry.ts");
const base={material:"chrome",roughness:0.2,metallic:0.9,ior:1.5,light:1,angle:0.6};
test("all material modes produce finite bounded RGB and transparent outside sphere",()=>{
  for(const material of ["chrome","glass","holo","matte"])for(const roughness of [0,0.5,1])for(const metallic of [0,1])for(const ior of [1.05,2.4]){
    for(const [x,y] of [[0,0],[0.4,0.3],[0.98,0],[0,-1]]){
      const rgb=shadeSphere(x,y,{...base,material,roughness,metallic,ior});
      assert.ok(rgb.every(v=>Number.isInteger(v)&&v>=0&&v<=255));
    }
  }
  assert.equal(shadeSphere(0.9,0.9,base),null);
});
test("Fresnel increases at grazing angles and material controls change shading",()=>{
  assert.ok(Math.abs(fresnel(1,1.5)-0.04)<1e-12);assert.equal(fresnel(0,1.5),1);
  assert.ok(fresnel(1,2)>fresnel(1,1.5));
  const point=[0.35,0.3],original=shadeSphere(...point,base);
  for(const change of [{roughness:0.95},{metallic:0},{light:0.2},{angle:2}])assert.notDeepEqual(shadeSphere(...point,{...base,...change}),original);
  assert.notDeepEqual(shadeSphere(...point,{...base,material:"glass",ior:1.05}),shadeSphere(...point,{...base,material:"glass",ior:2.4}));
  assert.ok(new Set(shadeSphere(...point,{...base,material:"holo"})).size>1);
});
test("all datasets are deterministic, balanced and bounded",()=>{
  for(const kind of ["xor","linear","circle","spiral"]){
    const a=generateDataset(kind,160,0.1,42),b=generateDataset(kind,160,0.1,42);
    assert.deepEqual(a,b);assert.notDeepEqual(a,generateDataset(kind,160,0.1,43));
    assert.equal(a.filter(s=>s.label===1).length,80);
    assert.ok(a.every(s=>[s.x,s.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)));
  }
});
test("stable sigmoid and BCE are finite at extreme logits",()=>{
  assert.equal(sigmoid(1000),1);assert.equal(sigmoid(-1000),0);
  for(const p of [0,0.5,1])for(const label of [0,1])assert.ok(Number.isFinite(binaryLoss(p,label)));
});
test("backpropagation matches finite-difference loss gradients for each activation",()=>{
  const data=generateDataset("xor",64,0.02,31),eps=1e-5,rate=0.01;
  for(const activation of ["tanh","relu","sigmoid"]){
    const net=new NeuralNetwork(5,activation,27);
    const arrays=[net.wx,net.wy,net.bias,net.output];
    const numerical=arrays.map(arr=>{
      const old=arr[0];arr[0]=old+eps;const hi=net.metrics(data).loss;arr[0]=old-eps;const lo=net.metrics(data).loss;arr[0]=old;
      return (hi-lo)/(2*eps);
    });
    const before=arrays.map(arr=>arr[0]);const bias=net.outputBias;
    net.outputBias=bias+eps;const hi=net.metrics(data).loss;net.outputBias=bias-eps;const lo=net.metrics(data).loss;net.outputBias=bias;
    net.train(data,rate);
    arrays.forEach((arr,i)=>assert.ok(Math.abs((before[i]-arr[0])/rate-numerical[i])<1e-5));
    assert.ok(Math.abs((bias-net.outputBias)/rate-(hi-lo)/(2*eps))<1e-5);
  }
});
test("training decreases linear classification loss and learns above 95 percent",()=>{
  const data=generateDataset("linear",160,0.04,42);
  const net=new NeuralNetwork(8,"tanh",143),before=net.metrics(data);
  for(let i=0;i<180;i++)net.train(data,0.3);
  const after=net.metrics(data);
  assert.ok(after.loss<before.loss*0.4);assert.ok(after.accuracy>0.95);assert.equal(after.epoch,180);
});
test("nonlinear network learns seeded XOR",()=>{
  const data=generateDataset("xor",160,0.05,42),net=new NeuralNetwork(8,"tanh",143),before=net.metrics(data);
  for(let i=0;i<1200;i++)net.train(data,0.3);
  const after=net.metrics(data);assert.ok(after.loss<before.loss*0.5);assert.ok(after.accuracy>0.9);
});
test("epoch cap, weight bounds and history cap prevent unbounded training",()=>{
  const net=new NeuralNetwork(4,"relu",143),data=generateDataset("circle",64,0.3,42);
  for(let i=0;i<MAX_EPOCHS+5;i++)net.train(data,1);
  assert.equal(net.epoch,MAX_EPOCHS);assert.ok(net.history.length<=MAX_HISTORY);
  for(const a of [net.wx,net.wy,net.bias,net.output])assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=20));
  assert.ok(Number.isFinite(net.metrics(data).loss));
});
function mockCanvas(){
  const calls=[];
  const ctx=new Proxy({}, {get(target,key){
    if(key in target)return target[key];
    if(key==="createImageData")return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
    return (...args)=>{assert.ok(args.every(a=>typeof a!=="number"||Number.isFinite(a)));calls.push([key,...args]);};
  }});
  return {canvas:{getContext:()=>ctx,width:1,height:1},calls};
}
test("material renderer caches stationary raster and invalidates on parameter changes",()=>{
  const old=globalThis.document,buffer=mockCanvas(),main=mockCanvas();
  globalThis.document={createElement:()=>buffer.canvas};
  try{
    const r=materialRenderer(main.canvas),values=normalizeValues(materialSchema,{quality:"96"});
    const frame={width:320,height:260,pixelRatio:2,elapsed:0,delta:0,values};
    r.draw(frame);r.draw(frame);
    assert.equal(buffer.calls.filter(c=>c[0]==="putImageData").length,1);
    r.draw({...frame,values:{...values,material:"glass"}});
    assert.equal(buffer.calls.filter(c=>c[0]==="putImageData").length,2);
    r.dispose();assert.equal(buffer.canvas.width,1);
  }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
test("neural renderer pauses, steps, trains, and reinitializes structural changes",()=>{
  const {canvas,calls}=mockCanvas(),reports=[];
  const r=createNeuralRenderer(m=>reports.push(m))(canvas);
  const frame={width:320,height:280,pixelRatio:1,elapsed:0,delta:0,values:normalizeValues(neuralSchema,{samples:64})};
  r.draw(frame);assert.equal(reports.at(-1).epoch,0);
  r.draw({...frame,manualStep:true});assert.equal(reports.at(-1).epoch,1);
  r.draw(frame);assert.equal(reports.at(-1).epoch,1);
  r.draw({...frame,delta:0.016});r.draw(frame);assert.equal(reports.at(-1).epoch,5);
  r.draw({...frame,values:{...frame.values,rate:0.5}});assert.equal(reports.at(-1).epoch,5);
  r.draw({...frame,values:{...frame.values,hidden:12}});assert.equal(reports.at(-1).epoch,0);
  assert.ok(calls.some(c=>c[0]==="fillRect"));r.dispose();
});
test("all eight routes are ready and material/neural schemas remain bounded",()=>{
  assert.equal(experiments.filter(e=>e.status==="ready").length,8);
  assert.equal(normalizeValues(materialSchema,{quality:"4096"}).quality,"144");
  assert.equal(normalizeValues(neuralSchema,{hidden:100,steps:100}).hidden,16);
  assert.equal(normalizeValues(neuralSchema,{steps:100}).steps,8);
});
