const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const cache=new Map();
function load(filename){
  filename=path.resolve(filename);
  if(cache.has(filename))return cache.get(filename).exports;
  const mod={exports:{}};cache.set(filename,mod);
  const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(filename,"utf8"),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2019}});
  assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  new Function("exports","module","require",outputText)(mod.exports,mod,name=>name.startsWith(".")?load(path.resolve(path.dirname(filename),name+".ts")):require(name));
  return mod.exports;
}
const root=path.resolve(__dirname,"../features/playground");
const {normalizeColor,hexToRgb,rgbToHex,blend,alpha,paletteFor,withPalette}=load(root+"/core/colors.ts");
const {normalizeValues,randomizeValues}=load(root+"/core/parameters.ts");
const {parsePresets,serializePresets}=load(root+"/core/presets.ts");
const names=["fluid","formula","typography","particles","audio","gravity","material","neural"];
const schemaFor=name=>{
  const model=load(root+"/experiments/"+name+"/model.ts");
  return withPalette(Object.entries(model).find(([key])=>key.endsWith("Schema"))[1],name==="material"?"shader":name);
};
test("RGB round trips full 24-bit range and rejects unsafe strings",()=>{
  for(const rgb of [[0,0,0],[255,255,255],[1,127,254],[255,0,128]])assert.deepEqual(hexToRgb(rgbToHex(rgb)),rgb);
  assert.equal(rgbToHex([-1,400,NaN]),"#00ff00");
  assert.equal(normalizeColor("#AABBCC"),"#aabbcc");
  assert.equal(normalizeColor("url(x)","#000000"),"#000000");
  assert.equal(blend("#000000","#ffffff",0.5),"#808080");
  assert.equal(alpha("#ff0080",0.5),"rgba(255,0,128,0.5)");
});
test("each experiment gets exactly one palette selector and three RGB colors; old values remain valid",()=>{
  for(const name of names){
    const schema=schemaFor(name),defaults=normalizeValues(schema,null);
    assert.equal(schema.filter(f=>f.id==="palette").length,1);
    assert.equal(schema.filter(f=>f.kind==="color").length,3);
    assert.ok(schema.find(f=>f.id==="palette").options.some(o=>o.value==="custom"));
    const v=normalizeValues(schema,{palette:"custom",colorPrimary:"#FF0000",colorSecondary:"#00FF00",colorBackground:"#0000FF"});
    assert.deepEqual(paletteFor(name==="material"?"shader":name,v),{primary:"#ff0000",secondary:"#00ff00",background:"#0000ff",custom:true});
    assert.equal(normalizeValues(schema,{palette:"custom",colorPrimary:"bad"}).colorPrimary,defaults.colorPrimary);
    assert.match(randomizeValues(schema,defaults,()=>0.999).colorPrimary,/^#ffffff$/);
  }
  assert.equal(paletteFor("fluid",{palette:"cyan"}).primary,"#52e0ef");
  assert.equal(paletteFor("neural",{}).secondary,"#f4c47c");
});
test("custom RGB presets survive save/reload and old presets gain defaults without migration",()=>{
  const schema=schemaFor("formula");
  const values=normalizeValues(schema,{palette:"custom",colorPrimary:"#123456",colorSecondary:"#abcdef",colorBackground:"#000000"});
  const saved=parsePresets(serializePresets([{id:"1",name:"RGB",values}]),schema)[0].values;
  assert.deepEqual(saved,values);
  const old=parsePresets(serializePresets([{id:"2",name:"Legacy",values:{palette:"cyan"}}]),schema)[0].values;
  assert.equal(old.palette,"cyan");
  assert.equal(paletteFor("formula",old).primary,"#9be8ef");
  assert.ok(/^#[0-9a-f]{6}$/.test(old.colorBackground));
});
function mockCanvas(){
  const calls=[],images=[];
  const ctx=new Proxy({},{
    set(target,key,value){target[key]=value;calls.push([key,value]);return true;},
    get(target,key){
      if(key in target)return target[key];
      if(key==="measureText")return text=>({width:text.length*24});
      if(key==="createImageData")return (w,h)=>({data:new Uint8ClampedArray(w*h*4)});
      if(key==="putImageData")return image=>images.push(image.data.slice());
      if(key==="createLinearGradient"||key==="createRadialGradient")return ()=>({addColorStop:(...args)=>calls.push(["stop",...args])});
      return (...args)=>calls.push([key,...args]);
    }
  });
  return {canvas:{getContext:()=>ctx,width:1,height:1},calls,images};
}
test("all eight actual renderers consume custom colors and raster buffers change",()=>{
  const old=globalThis.document;
  try{
    for(const name of names){
      const main=mockCanvas(),buffer=mockCanvas();
      globalThis.document={createElement:()=>buffer.canvas};
      const exports=load(root+"/experiments/"+name+"/renderer.ts");
      const factory=name==="audio"?exports.createAudioRenderer({mode:"demo",read:()=>false}):name==="neural"?exports.createNeuralRenderer(()=>{}):name==="gravity"?exports.gravityRenderer:name==="particles"?exports.particleRenderer:Object.values(exports)[0];
      const r=factory(main.canvas),schema=schemaFor(name);
      const initial=normalizeValues(schema,{});
      const frame={width:320,height:280,pixelRatio:1,elapsed:0,delta:0,values:initial};
      r.draw(frame);
      const before=buffer.images.at(-1);main.calls.length=0;
      const values=normalizeValues(schema,{...initial,palette:"custom",colorPrimary:"#ff0000",colorSecondary:"#00ff00",colorBackground:"#0000ff"});
      r.draw({...frame,values});
      if(name==="fluid"){
        const after=buffer.images.at(-1);assert.notDeepEqual(after,before);
        assert.deepEqual(Array.from(after.slice(0,4)),[0,0,255,255]);
      }else{
        assert.ok(main.calls.some(c=>c[0]==="fillStyle"&&c[1]==="#0000ff"),name+" background");
        if(name==="material")assert.notDeepEqual(buffer.images.at(-1),before);
        else{
          assert.ok(main.calls.some(c=>c.includes("#ff0000")),name+" primary");
          assert.ok(main.calls.some(c=>c.includes("#00ff00")),name+" secondary");
        }
      }
      r.dispose();
    }
  }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
