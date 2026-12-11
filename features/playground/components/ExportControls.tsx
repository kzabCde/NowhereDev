"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { canRecord, exportName, pngBlob, recordCanvas, type Recording } from "../core/export";
const button = "min-h-11 border border-border bg-background px-3 py-2 text-sm hover:border-primary disabled:opacity-50";
export default function ExportControls({canvasRef,slug,playing,disabled,resetToken}:{
  canvasRef:RefObject<HTMLCanvasElement>;slug:string;playing:boolean;disabled:boolean;resetToken:number;
}){
  const {language}=useLanguage(),th=language==="th";
  const [supported,setSupported]=useState(false);
  const [state,setState]=useState<"idle"|"png"|"recording"|"finishing"|"error">("idle");
  const [output,setOutput]=useState<{url:string;name:string}|null>(null);
  const url=useRef<string|null>(null),recording=useRef<Recording|null>(null),generation=useRef(0);
  function clearOutput(){if(url.current)URL.revokeObjectURL(url.current);url.current=null;setOutput(null);}
  function result(blob:Blob,ext:string){clearOutput();url.current=URL.createObjectURL(blob);setOutput({url:url.current,name:exportName(slug,ext)});setState("idle");}
  useEffect(()=>{
    setSupported(canRecord(canvasRef.current));
    const cancel=()=>{generation.current++;recording.current?.cancel();recording.current=null;};
    const hide=()=>{if(document.hidden){cancel();setState("idle");}};
    document.addEventListener("visibilitychange",hide);
    setState("idle");setOutput(null);
    return ()=>{cancel();if(url.current)URL.revokeObjectURL(url.current);url.current=null;document.removeEventListener("visibilitychange",hide);};
  },[canvasRef,resetToken]);
  useEffect(()=>{
    if(disabled){generation.current++;recording.current?.cancel();recording.current=null;setState("idle");}
  },[disabled]);
  async function png(){
    if(!canvasRef.current)return;
    const id=++generation.current;setState("png");
    try{const blob=await pngBlob(canvasRef.current);if(generation.current===id)result(blob,"png");}
    catch{if(generation.current===id)setState("error");}
  }
  function start(){
    if(!canvasRef.current||!playing||recording.current)return;
    const id=++generation.current;clearOutput();setState("recording");
    try{
      recording.current=recordCanvas(canvasRef.current,blob=>{if(generation.current===id){recording.current=null;result(blob,"mp4");}},()=>{if(generation.current===id){recording.current=null;setState("error");}});
    }catch{recording.current=null;setState("error");}
  }
  function stop(){setState("finishing");recording.current?.stop();}
  const busy=state==="recording"||state==="finishing"||state==="png";
  return <section aria-label={th?"ส่งออกภาพ":"Export artwork"} className="space-y-2">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={disabled||busy} onClick={()=>void png()}>{th?"ส่งออก PNG":"Export PNG"}</button>
      {state==="recording"?<button type="button" className={button} onClick={stop}>{th?"หยุดบันทึกวิดีโอ":"Stop recording"}</button>:<button type="button" className={button} disabled={disabled||busy||!supported||!playing} onClick={start}>{th?"บันทึกวิดีโอ MP4":"Record video MP4"}</button>}
      {output&&<a className={button+" inline-flex items-center break-all underline"} download={output.name} href={output.url}>{th?"ดาวน์โหลดไฟล์":"Download export"}</a>}
    </div>
    <p className="text-xs text-muted-foreground">{supported?(th?"บันทึก MP4 เฉพาะภาพ ไม่รวมเสียง สูงสุด 15 วินาที (กดเล่นก่อน)":"MP4 video is silent canvas-only, up to 15 seconds (press Play first)."):(th?"เบราว์เซอร์นี้ไม่รองรับการบันทึก MP4 โดยตรง ยังส่งออก PNG ได้":"Native MP4 recording unavailable in this browser; PNG remains available.")}</p>
    <p role="status" className="text-xs text-muted-foreground">{state==="recording"?(th?"กำลังบันทึก…":"Recording…"):state==="finishing"||state==="png"?(th?"กำลังสร้างไฟล์…":"Preparing export…"):state==="error"?(th?"ส่งออกไม่สำเร็จ ลองอีกครั้ง หรือใช้เบราว์เซอร์ที่รองรับ MP4":"Export failed. Try again or use a browser with MP4 recording support."):output?(th?"ไฟล์พร้อมดาวน์โหลด":"Export ready."):""}</p>
  </section>;
}
