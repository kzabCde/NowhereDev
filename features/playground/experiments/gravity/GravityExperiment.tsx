"use client";
import { useMemo, useState } from "react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { gravitySchema } from "./model";
import { createGravityRenderer } from "./renderer";
import { gravityScenarios } from "./modes";
import type { Telemetry } from "./telemetry";
export default function GravityExperiment(){
  const {language}=useLanguage();
  const th=language==="th";
  const [stats,setStats]=useState<Telemetry|null>(null),[show,setShow]=useState(true);
  const factory=useMemo(()=>createGravityRenderer(setStats),[]);
  const labels=stats?[[th?"วัตถุ":"Objects",stats.count+"/"+stats.limit],[th?"การชน":"Collisions",stats.collisions],[th?"เกิดใหม่":"Births",stats.spawned],[th?"แตกตัว":"Splits",stats.fragments],[th?"รุ่น":"Generation",stats.generation],[th?"เวลาจำลอง":"Simulated time",stats.elapsed.toFixed(1)+" s"],["FPS",stats.fps??"—"],[th?"กำแพง":"User walls",stats.walls]]:[];
  const toolbar=<section aria-label={th?"สถิติการจำลอง":"Simulation telemetry"} className="space-y-3">
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show} onChange={e=>setShow(e.currentTarget.checked)}/>{th?"แสดงสถิติ":"Show telemetry"}</label>
    {show&&stats&&<><dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{labels.map(([label,value])=><div key={label} className="border border-border p-2"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-mono tabular-nums" data-stat={label}>{value}</dd></div>)}</dl>
      <svg viewBox="0 0 320 64" className="h-20 w-full" role="img" aria-label={th?"กราฟจำนวนวัตถุ":"Population history"}>
        <path d="M0 4H320 M0 60H320" stroke="currentColor" opacity=".2" fill="none"/>
        <polyline fill="none" stroke="currentColor" strokeWidth="1.5" points={stats.history.map((p,i)=>((i/Math.max(1,stats.history.length-1))*320)+","+(60-Math.min(1,p.count/stats.limit)*56)).join(" ")}/>
      </svg><p className="text-xs text-muted-foreground">{th?"ประวัติ 120 ตัวอย่างล่าสุด · FPS คืออัตราการวาด Canvas โดยประมาณ":"Last 120 samples · FPS is the approximate canvas draw rate."}</p></>}
  </section>;
  return <>
    <ExperimentShell slug="gravity" schema={gravitySchema} factory={factory} scenarios={gravityScenarios} toolbar={toolbar} stepLabel={{en:"Step physics",th:"ขยับฟิสิกส์หนึ่งขั้น"}} onReset={()=>setStats(null)} interactive />
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{language==="th"?"เลือกเครื่องมือเพื่อสร้าง จับลาก ขว้าง ดึงดูด ผลัก ลบ วาดกำแพง สร้างแรงลม หรือตรึงวัตถุ กดเล่นเพื่อเริ่มฟิสิกส์ Matter.js แตะหรือคลิกเพื่อสร้างวัตถุตามรูปทรงที่เลือก ลากแล้วปล่อยเพื่อกำหนดความเร็วเริ่มต้น หรือใช้ปุ่มโต้ตอบที่จุดกลาง รูปทรง ความหนาแน่น และการหมุนมีผลกับวัตถุที่เกิดใหม่ วัตถุเดิมไม่เปลี่ยน เลือกขอบเขตโลก สิ่งกีดขวาง มุม และทิศแรงโน้มถ่วง (0° ลง, 90° ขวา) ปรับแรงโน้มถ่วง ความเด้ง แรงเสียดทาน และแรงต้าน เลือกสไตล์ภาพและพฤติกรรมสี โดยใช้ Custom RGB สองสีที่แตกต่างกันเพื่อเห็นการไล่สีชัดเจน เปิดเพิ่มวัตถุเมื่อชนเพื่อสร้างวัตถุใหม่ตามโอกาสและรุ่นที่กำหนด เมื่อเต็มจะหยุดสร้างทั้งอัตโนมัติและด้วยมือ หากปิดโหมดนี้ การสร้างด้วยมือจะนำวัตถุเก่าสุดออกเมื่อเต็ม ลดจำนวนสูงสุดจะนำวัตถุเก่าสุดออก":"Choose Spawn, Grab, Launch, Attract, Repel, Erase, Draw wall, Wind or Freeze. Press Play to run Matter.js physics. Click or tap to spawn the selected shape, or drag and release to set its initial velocity. Interact at center is a keyboard-accessible alternative. Shape, density and spin settings apply to newly spawned bodies; existing bodies retain their properties. Choose boundary, static obstacles, orientation and gravity direction (0° down, 90° right). Open/wrap sends bodies across the opposite edge. Adjust gravity, restitution, friction and drag. Select a visual style and color behavior; use two distinct Custom RGB colors to see transitions clearly. Enable Multiply on collision to spawn children under the selected chance, cooldown and generation limit. At capacity both automatic and manual spawning stop in this mode. In classic mode manual spawning evicts the oldest body. Lowering the limit trims the oldest bodies."}</p>
  </>;
}
