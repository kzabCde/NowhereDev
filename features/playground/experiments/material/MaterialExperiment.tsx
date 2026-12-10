"use client";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { materialSchema } from "./model";
import { materialRenderer } from "./renderer";
export default function MaterialExperiment(){
  const {language}=useLanguage(),th=language==="th";
  return <>
    <ExperimentShell slug="shader" schema={materialSchema} factory={materialRenderer}/>
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{th?"ทดลองแสงสะท้อน ความหยาบ และวัสดุโครเมียม แก้ว โฮโลกราฟิก หรือผิวด้าน Metallic ใช้กับ Chrome/Matte และ IOR ใช้กับ Glass กดเล่นเพื่อหมุนแสงสภาพแวดล้อม ภาพนี้เป็น Software Shader เชิงประมาณ ไม่ใช่การเรนเดอร์ PBR หรือ Ray Tracing เต็มรูปแบบ":"Explore reflection, roughness and chrome, glass, holographic or matte materials. Metallic affects Chrome/Matte; IOR affects Glass. Play rotates the studio environment. This is a procedural software shader approximation, not full PBR or ray tracing."}</p>
  </>;
}
