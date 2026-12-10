"use client";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { gravitySchema } from "./model";
import { gravityRenderer } from "./renderer";
export default function GravityExperiment(){
  const {language}=useLanguage();
  return <>
    <ExperimentShell slug="gravity" schema={gravitySchema} factory={gravityRenderer} interactive />
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{language==="th"?"กดเล่นเพื่อเริ่มฟิสิกส์ Matter.js แตะหรือคลิกเพื่อสร้างวงกลม ลากแล้วปล่อยเพื่อกำหนดความเร็วเริ่มต้น หรือใช้ปุ่มโต้ตอบที่จุดกลาง ปรับแรงโน้มถ่วง ความเด้ง แรงเสียดทาน และแรงต้าน วัตถุเก่าสุดจะถูกนำออกเมื่อถึงจำนวนสูงสุด":"Press Play to run Matter.js physics. Click or tap to spawn a circle, or drag and release to set its initial velocity. Interact at center is a keyboard-accessible alternative. Adjust gravity, restitution, friction and drag. The oldest body is removed when the limit is reached."}</p>
  </>;
}
