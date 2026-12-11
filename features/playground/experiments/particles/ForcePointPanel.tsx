"use client";
import { useState } from "react";
import type { Values } from "../../core/parameters";
import { FORCE_TYPES,FALLOFFS,forceFromValues,type ForceType,type Falloff } from "./forces";
import { MAX_FORCE_POINTS,parseForcePoints,serializeForcePoints,addForcePoint,updateForcePoint,type ForcePoint } from "./forcePoints";

const typeLabels:Record<ForceType,{en:string;th:string}>={
  attract:{en:"Attraction",th:"ดึงดูด"},repel:{en:"Repulsion",th:"ผลัก"},vortex:{en:"Vortex",th:"แรงหมุน"},
  turbulence:{en:"Turbulence",th:"แรงปั่นป่วน"},wind:{en:"Directional wind",th:"แรงลม"},gravity:{en:"Local gravity",th:"แรงโน้มถ่วงเฉพาะจุด"}
};
const falloffLabels:Record<Falloff,{en:string;th:string}>={linear:{en:"Linear",th:"เชิงเส้น"},smooth:{en:"Smooth",th:"นุ่มนวล"},quadratic:{en:"Quadratic",th:"กำลังสอง"},constant:{en:"Constant",th:"คงที่"}};
const button="min-h-11 border border-border bg-background px-3 py-2 text-sm disabled:opacity-50";
const select="min-h-11 w-full min-w-0 border border-border bg-background px-2 text-sm";
export default function ForcePointPanel({values,update,language}:{values:Values;update:(patch:Values)=>void;language:"en"|"th"}){
  const th=language==="th",points=parseForcePoints(values.forcePoints),[selected,setSelected]=useState<number|null>(null);
  const current=points.find(p=>p.id===selected)??points[0];
  const save=(next:readonly ForcePoint[])=>update({forcePoints:serializeForcePoints(next)});
  const edit=(patch:Partial<ForcePoint>)=>{if(current)save(updateForcePoint(points,current.id,patch));};
  const add=()=>{
    const next=addForcePoint(points,forceFromValues(values));
    if(next.length>points.length){save(next);setSelected(next[next.length-1].id);}
  };
  const remove=()=>{if(current){save(points.filter(p=>p.id!==current.id));setSelected(null);}};
  const range=(key:"x"|"y"|"z"|"strength"|"radius"|"azimuth"|"elevation",label:string,min:number,max:number,step:number)=>{
    if(!current)return null;
    return <label key={key} className="block space-y-1 text-sm"><span className="flex justify-between gap-2"><span>{label}</span><span className="font-mono tabular-nums">{current[key].toFixed(step>=1?0:2)}</span></span><input aria-label={label} type="range" className="w-full min-h-8" min={min} max={max} step={step} value={current[key]} onChange={e=>edit({[key]:Number(e.currentTarget.value)})}/></label>;
  };
  return <section aria-label={th?"สนามแรงถาวร":"Persistent force points"} className="space-y-3 border border-border p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-medium">{th?"สนามแรงถาวร":"Persistent force points"}</h2><span data-testid="force-point-count" className="font-mono text-xs">{points.length}/{MAX_FORCE_POINTS}</span></div>
    <p className="text-xs text-muted-foreground">{th?"เพิ่มที่ศูนย์กลางแล้วปรับ XYZ สนามแรงทำงานระหว่างเล่นหรือ Step และบันทึกพร้อม Preset ได้":"Add at the center, then edit XYZ. Fields act during Play or Step and are saved with presets."}</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={points.length>=MAX_FORCE_POINTS} onClick={add}>{th?"เพิ่มสนามแรง":"Add force point"}</button>
      <button type="button" className={button} disabled={!points.length} onClick={()=>{save([]);setSelected(null);}}>{th?"ล้างสนามแรงทั้งหมด":"Clear force points"}</button>
    </div>
    {current&&<>
      <label className="block space-y-1 text-sm">{th?"เลือกสนามแรง":"Selected force point"}<select aria-label={th?"เลือกสนามแรง":"Selected force point"} value={current.id} onChange={e=>setSelected(Number(e.currentTarget.value))} className={select}>{points.map(p=><option key={p.id} value={p.id}>F{p.id} · {typeLabels[p.type][language]}{p.enabled?"":th?" (ปิด)":" (off)"}</option>)}</select></label>
      <label className="flex items-center gap-2 min-h-11 text-sm"><input type="checkbox" checked={current.enabled} onChange={e=>edit({enabled:e.currentTarget.checked})}/>{th?"เปิดสนามแรงจุดนี้":"Enable force point"}</label>
      <label className="block space-y-1 text-sm">{th?"ประเภทสนามแรง":"Point force type"}<select aria-label={th?"ประเภทสนามแรง":"Point force type"} value={current.type} onChange={e=>edit({type:e.currentTarget.value as ForceType})} className={select}>{FORCE_TYPES.map(t=><option key={t} value={t}>{typeLabels[t][language]}</option>)}</select></label>
      {range("x",th?"ตำแหน่ง X":"Point X",0,1,0.01)}
      {range("y",th?"ตำแหน่ง Y":"Point Y",0,1,0.01)}
      {values.dimension==="3d"&&range("z",th?"ตำแหน่ง Z":"Point Z",0,1,0.01)}
      {range("strength",th?"ความแรงจุด":"Point strength",0,3,0.1)}
      {range("radius",th?"รัศมีจุด":"Point radius",0.05,1,0.025)}
      <label className="block space-y-1 text-sm">{th?"การลดแรงของจุด":"Point falloff"}<select aria-label={th?"การลดแรงของจุด":"Point falloff"} value={current.falloff} onChange={e=>edit({falloff:e.currentTarget.value as Falloff})} className={select}>{FALLOFFS.map(f=><option key={f} value={f}>{falloffLabels[f][language]}</option>)}</select></label>
      {range("azimuth",th?"มุมทิศแรงจุด":"Point azimuth",0,360,5)}
      {values.dimension==="3d"&&range("elevation",th?"มุมยกแรงจุด":"Point elevation",-90,90,5)}
      <button type="button" className={button} onClick={remove}>{th?"ลบสนามแรงที่เลือก":"Remove selected force point"}</button>
    </>}
  </section>;
}
