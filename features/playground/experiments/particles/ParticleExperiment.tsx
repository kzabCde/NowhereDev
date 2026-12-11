"use client";
import { useMemo, useState } from "react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { particleSchema } from "./model";
import type { ParticleStatus } from "./gpu";
import { createParticleRenderer } from "./renderer";
export default function ParticleExperiment(){
  const {language}=useLanguage();
  const [status,setStatus]=useState<ParticleStatus|null>(null);
  const factory=useMemo(()=>createParticleRenderer(setStatus),[]);
  const th=language==="th";
  const toolbar=<p aria-live="polite" className="text-sm text-muted-foreground" data-testid="particle-render-status">{status?`${status.backend==="webgl2"?"WebGL2":"Canvas 2D"} · ${status.active.toLocaleString()} / ${status.requested.toLocaleString()} ${th?"อนุภาค":"particles"} · ${th?"เพดาน":"limit"} ${status.limit.toLocaleString()}`:th?"กำลังเตรียมระบบแสดงผล":"Preparing renderer"}{status&&status.active<status.requested?(th?" — จำกัดตามระบบแสดงผลและคุณภาพ":" — limited by backend and quality"):""}</p>;
  return <>
    <ExperimentShell slug="particles" schema={particleSchema} factory={factory} toolbar={toolbar} stepLabel={{en:"Step particles",th:"ขยับอนุภาคหนึ่งขั้น"}} interactive />
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{language==="th"?"กดเล่นเพื่อหมุนและเปลี่ยนรูปทรงอย่างต่อเนื่อง เลือกทรงกลม วงแหวน เกลียว หรือตาราง แล้วลากเพื่อดึงดูดหรือผลักอนุภาค ใช้ปุ่มโต้ตอบที่จุดกลางแทนการลากได้":"Press Play for continuous rotation and shape morphing. Choose sphere projection, ring, spiral or grid and drag to attract or repel particles. Interact at center provides a keyboard-accessible alternative."}</p>
  </>;
}
