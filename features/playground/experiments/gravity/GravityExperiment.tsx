"use client";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { gravitySchema } from "./model";
import { gravityRenderer } from "./renderer";
export default function GravityExperiment(){
  const {language}=useLanguage();
  return <>
    <ExperimentShell slug="gravity" schema={gravitySchema} factory={gravityRenderer} interactive />
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{language==="th"?"เลือกเครื่องมือเพื่อสร้าง จับลาก ขว้าง ดึงดูด ผลัก ลบ วาดกำแพง สร้างแรงลม หรือตรึงวัตถุ กดเล่นเพื่อเริ่มฟิสิกส์ Matter.js แตะหรือคลิกเพื่อสร้างวัตถุตามรูปทรงที่เลือก ลากแล้วปล่อยเพื่อกำหนดความเร็วเริ่มต้น หรือใช้ปุ่มโต้ตอบที่จุดกลาง รูปทรง ความหนาแน่น และการหมุนมีผลกับวัตถุที่เกิดใหม่ วัตถุเดิมไม่เปลี่ยน เลือกขอบเขตโลก สิ่งกีดขวาง มุม และทิศแรงโน้มถ่วง (0° ลง, 90° ขวา) ปรับแรงโน้มถ่วง ความเด้ง แรงเสียดทาน และแรงต้าน เลือกสไตล์ภาพและพฤติกรรมสี โดยใช้ Custom RGB สองสีที่แตกต่างกันเพื่อเห็นการไล่สีชัดเจน เปิดเพิ่มวัตถุเมื่อชนเพื่อสร้างวัตถุใหม่ตามโอกาสและรุ่นที่กำหนด เมื่อเต็มจะหยุดสร้างทั้งอัตโนมัติและด้วยมือ หากปิดโหมดนี้ การสร้างด้วยมือจะนำวัตถุเก่าสุดออกเมื่อเต็ม ลดจำนวนสูงสุดจะนำวัตถุเก่าสุดออก":"Choose Spawn, Grab, Launch, Attract, Repel, Erase, Draw wall, Wind or Freeze. Press Play to run Matter.js physics. Click or tap to spawn the selected shape, or drag and release to set its initial velocity. Interact at center is a keyboard-accessible alternative. Shape, density and spin settings apply to newly spawned bodies; existing bodies retain their properties. Choose boundary, static obstacles, orientation and gravity direction (0° down, 90° right). Open/wrap sends bodies across the opposite edge. Adjust gravity, restitution, friction and drag. Select a visual style and color behavior; use two distinct Custom RGB colors to see transitions clearly. Enable Multiply on collision to spawn children under the selected chance, cooldown and generation limit. At capacity both automatic and manual spawning stop in this mode. In classic mode manual spawning evicts the oldest body. Lowering the limit trims the oldest bodies."}</p>
  </>;
}
