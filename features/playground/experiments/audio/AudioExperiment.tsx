"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import ExperimentShell from "../../components/ExperimentShell";
import { audioSchema, MAX_AUDIO_BYTES } from "./model";
import { AudioSource, type SourceMode } from "./source";
import { createAudioRenderer } from "./renderer";

export default function AudioExperiment(){
  const {language}=useLanguage(),th=language==="th";
  const [source]=useState(()=>new AudioSource());
  const factory=useMemo(()=>createAudioRenderer(source),[source]);
  const [mode,setMode]=useState<SourceMode>("demo");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<"size"|"file"|"mic"|null>(null);
  const [name,setName]=useState("");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{setRevision(v=>v+1);},[mode]);
  const request=useRef(0);
  const stop=()=>{request.current++;source.stop();setMode("demo");setBusy(false);setName("");setError(null);};
  useEffect(()=>{
    const visibility=()=>{if(document.hidden){request.current++;source.stop();setMode("demo");setBusy(false);setName("");}};
    document.addEventListener("visibilitychange",visibility);
    return ()=>{request.current++;source.stop();document.removeEventListener("visibilitychange",visibility);};
  },[source]);
  async function startFile(file:File){
    stop();
    if(!file.size||file.size>MAX_AUDIO_BYTES){setError("size");return;}
    const id=++request.current;setBusy(true);
    try{
      const ok=await source.startFile(file,()=>{if(request.current===id){setMode("demo");setName("");setBusy(false);}});
      if(request.current===id&&ok){setMode("file");setName(file.name);}
    }catch{if(request.current===id)setError("file");}
    finally{if(request.current===id)setBusy(false);}
  }
  async function startMic(){
    stop();const id=++request.current;setBusy(true);
    try{const ok=await source.startMicrophone();if(request.current===id&&ok)setMode("microphone");}
    catch{if(request.current===id)setError("mic");}
    finally{if(request.current===id)setBusy(false);}
  }
  const button="min-h-11 border border-border bg-background px-3 py-2 text-sm hover:border-primary disabled:opacity-50";
  const toolbar=<div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} aria-pressed={mode==="demo"&&!busy} onClick={stop}>{th?"สัญญาณตัวอย่าง (ไม่มีเสียง)":"Silent demo signal"}</button>
      <label className={button+" cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-primary"}>
        {th?"เลือกไฟล์เสียง":"Choose audio file"}
        <input type="file" accept="audio/*" className="sr-only" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void startFile(file);}} />
      </label>
      <button type="button" className={button} aria-pressed={mode==="microphone"} onClick={()=>void startMic()} disabled={busy}>{th?"เปิดไมโครโฟน":"Enable microphone"}</button>
      <button type="button" className={button} onClick={stop} disabled={!busy&&mode==="demo"}>{th?"หยุดแหล่งเสียง":"Stop source"}</button>
    </div>
    <p role="status" className="break-all text-xs text-muted-foreground">{busy?(th?"กำลังเปิดแหล่งเสียง…":"Opening audio source…"):mode==="file"?(th?"กำลังเล่นไฟล์: ":"Playing file: ")+name:mode==="microphone"?(th?"เปิดไมโครโฟนอยู่ (ไม่ส่งเสียงออกลำโพง)":"Microphone active (no speaker monitoring)"):(th?"สัญญาณจำลอง":"Synthetic demo signal")}</p>
    {error&&<p role="alert" className="text-sm text-error">{error==="size"?(th?"เลือกไฟล์เสียงไม่เกิน 50 MB และไม่ว่างเปล่า":"Choose a nonempty audio file up to 50 MB."):error==="mic"?(th?"เปิดไมโครโฟนไม่ได้ ตรวจสอบสิทธิ์และ HTTPS":"Microphone unavailable. Check permission and HTTPS."):(th?"ไม่สามารถเล่นไฟล์เสียงนี้ได้":"This audio file could not be played.")}</p>}
  </div>;
  return <>
    <ExperimentShell slug="audio" schema={audioSchema} factory={factory} toolbar={toolbar} revision={revision} onReset={stop} />
    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{th?"กด Play ใน Workspace เพื่อให้ภาพตอบสนองต่อเสียงแบบต่อเนื่อง ปุ่ม Pause หยุดเฉพาะภาพ ส่วน Stop source จะหยุดเสียงและปิดไมโครโฟน ไฟล์และเสียงประมวลผลในเครื่อง ไม่บันทึกหรือส่งขึ้นเซิร์ฟเวอร์ เมื่อซ่อนแท็บหรือออกจากหน้านี้จะหยุดแหล่งเสียง":"Press Play in the workspace for continuous audio-reactive visuals. Pause freezes visuals only; Stop source stops playback and releases the microphone. Audio is processed locally, not recorded or uploaded. Hiding the tab or leaving the page stops the source."}</p>
  </>;
}
