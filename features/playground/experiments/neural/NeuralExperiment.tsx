"use client";
import { useMemo, useState } from "react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { MAX_EPOCHS, neuralSchema, type Metrics } from "./model";
import { createNeuralRenderer } from "./renderer";
export default function NeuralExperiment(){
  const {language}=useLanguage(),th=language==="th";
  const [metrics,setMetrics]=useState<Metrics|null>(null);
  const factory=useMemo(()=>createNeuralRenderer(setMetrics),[]);
  const toolbar=<div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
    <span>{th?"รอบฝึก":"Epoch"} <strong className="font-mono tabular-nums">{metrics?.epoch??0}/{MAX_EPOCHS}</strong></span>
    <span>Loss <strong className="font-mono tabular-nums">{metrics?.loss.toFixed(4)??"—"}</strong></span>
    <span>{th?"ความแม่นยำชุดฝึก":"Training accuracy"} <strong className="font-mono tabular-nums">{metrics?(metrics.accuracy*100).toFixed(1)+"%":"—"}</strong></span>
    {metrics?.epoch===MAX_EPOCHS&&<span role="status" className="text-muted-foreground">{th?"ถึงจำนวนรอบสูงสุดแล้ว กด Reset เพื่อเริ่มใหม่":"Epoch limit reached. Reset to start again."}</span>}
  </div>;
  return <>
    <ExperimentShell slug="neural" schema={neuralSchema} factory={factory} toolbar={toolbar} stepLabel={{en:"Train 1 epoch",th:"ฝึก 1 รอบ"}}/>
    <div className="mt-4 space-y-2 text-sm leading-relaxed text-muted-foreground">
      <p>{th?"โครงข่าย 2 อินพุต → ชั้นซ่อน → 1 เอาต์พุต ฝึกด้วย Binary Cross-Entropy และ Backpropagation จริง กด Play เพื่อฝึกต่อเนื่องหรือฝึกทีละรอบ เปลี่ยนชุดข้อมูล จำนวนโหนด Activation Noise หรือ Seed จะเริ่มโมเดลใหม่ ส่วน Learning Rate ปรับระหว่างฝึกได้":"A 2-input → hidden layer → 1-output network trained with real binary cross-entropy and backpropagation. Play trains continuously; Train 1 epoch performs an explicit step. Changing data, hidden units, activation, noise or seed starts a new model; learning rate can change during training."}</p>
      <p>{th?"จุดวงกลม (สีหลัก) = คลาส 1 สี่เหลี่ยม (สีรอง) = คลาส 0 พื้นที่สีคือผลทำนายของโมเดล ความแม่นยำที่แสดงเป็นข้อมูลฝึก ไม่ใช่ชุดทดสอบ Preset เก็บเฉพาะค่าตั้งต้น ไม่เก็บน้ำหนักโมเดล ทุกอย่างประมวลผลใน Browser":"Circles (primary color) = class 1, squares (secondary color) = class 0. Background colors show model predictions. Accuracy is measured on training data, not a held-out set. Presets store settings, not weights. All processing is local."}</p>
    </div>
  </>;
}
