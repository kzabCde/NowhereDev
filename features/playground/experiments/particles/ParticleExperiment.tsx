"use client";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { particleSchema } from "./model";
import { particleRenderer } from "./renderer";
export default function ParticleExperiment(){
  const {language}=useLanguage();
  return <>
    <ExperimentShell slug="particles" schema={particleSchema} factory={particleRenderer} interactive />
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{language==="th"?"กดเล่นเพื่อหมุนและเปลี่ยนรูปทรงอย่างต่อเนื่อง เลือกทรงกลม วงแหวน เกลียว หรือตาราง แล้วลากเพื่อดึงดูดหรือผลักอนุภาค ใช้ปุ่มโต้ตอบที่จุดกลางแทนการลากได้":"Press Play for continuous rotation and shape morphing. Choose sphere projection, ring, spiral or grid and drag to attract or repel particles. Interact at center provides a keyboard-accessible alternative."}</p>
  </>;
}
