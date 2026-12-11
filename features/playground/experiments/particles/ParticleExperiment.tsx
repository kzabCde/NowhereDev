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
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{language==="th"?"เลือก 2D หรือ True 3D และรูปทรงจาก 10 แบบ กด Play หรือ Step particles เพื่อเปลี่ยนรูปทรงอย่างต่อเนื่องโดยไม่รีเซ็ตอนุภาคเดิม โหมด 3D ใช้มุมมอง Perspective คงที่และแรงจากตัวชี้บนระนาบกลาง การควบคุมกล้องจะเพิ่มใน P04":"Choose 2D or True 3D and one of ten formations. Press Play or Step particles to morph without resetting existing particles. 3D uses a fixed perspective view and pointer forces on its center plane; camera navigation is planned for P04."}</p>
  </>;
}
