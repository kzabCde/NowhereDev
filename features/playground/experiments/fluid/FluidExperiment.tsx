"use client";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { fluidSchema } from "./model";
import { fluidRenderer } from "./renderer";
export default function FluidExperiment(){
  const {language}=useLanguage();
  return <>
    <ExperimentShell slug="fluid" schema={fluidSchema} factory={fluidRenderer} interactive />
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{language==="th"?"กดเล่นเพื่อให้ของเหลวไหล ลากเมาส์หรือนิ้วบนภาพเพื่อเติมสีและแรง หรือใช้ปุ่มโต้ตอบที่จุดกลาง ปรับความหนืด การแพร่ และการจางสีได้ กริดจำลองสองมิติบน CPU ไม่ใช่ CFD ระดับวิศวกรรม":"Press Play to evolve the fluid. Drag a mouse or finger to inject dye and momentum, or use Interact at center. Adjust viscosity, diffusion and decay. This is a 2D CPU grid approximation, not engineering-grade CFD."}</p>
  </>;
}
