import type { Parameter } from "../../core/parameters";
const option = (value:string,en:string,th:string) => ({value,label:{en,th}});
export const audioSchema:readonly Parameter[]=[
  {id:"mode",kind:"select",label:{en:"Visual mode",th:"รูปแบบภาพ"},initial:"spectrum",options:[option("spectrum","Spectrum","สเปกตรัม"),option("wave","Waveform","รูปคลื่น"),option("radial","Radial spectrum","สเปกตรัมวงกลม")]},
  {id:"bands",kind:"range",label:{en:"Frequency bands",th:"จำนวนแถบความถี่"},min:16,max:128,step:16,initial:64},
  {id:"gain",kind:"range",label:{en:"Visual gain",th:"ความไวของภาพ"},min:0.5,max:3,step:0.1,initial:1.2},
  {id:"smoothing",kind:"range",label:{en:"FFT smoothing",th:"ความเรียบของ FFT"},min:0,max:0.95,step:0.05,initial:0.75},
  {id:"palette",kind:"select",label:{en:"Palette",th:"ชุดสี"},initial:"mono",options:[option("mono","Monochrome","ขาวดำ"),option("cyan","Ice cyan","ฟ้า"),option("amber","Amber","อำพัน")]},
  {id:"grid",kind:"toggle",label:{en:"Grid",th:"เส้นตาราง"},initial:true},
];
export const FFT_SIZE=2048;
export const MAX_AUDIO_BYTES=50*1024*1024;
export function spectrumBands(data: ArrayLike<number>, count:number, gain:number):number[]{
  const n=Math.max(1,Math.min(128,Math.floor(count)));
  if(!data.length)return Array(n).fill(0);
  // Log-spaced groups over available positive-frequency FFT bins.
  const last=data.length;
  return Array.from({length:n},(_,i)=>{
    const start=Math.min(last-1,Math.floor(Math.pow(last,i/n)-1));
    const end=Math.min(last,Math.max(start+1,Math.floor(Math.pow(last,(i+1)/n))));
    let power=0;
    for(let j=start;j<end;j++)power+=(Math.max(0,Math.min(255,data[j]))/255)**2;
    return Math.min(1,Math.sqrt(power/(end-start))*gain);
  });
}
export function demoSignal(time:number,frequency:Uint8Array,wave:Uint8Array){
  for(let i=0;i<frequency.length;i++){
    const x=i/frequency.length;
    frequency[i]=Math.round(255*Math.min(1,Math.exp(-x*7)*(0.18+0.68*Math.abs(Math.sin(i*0.047+time*2)*Math.cos(i*0.013-time*1.3)))));
  }
  for(let i=0;i<wave.length;i++){
    const t=i/wave.length*Math.PI*2;
    wave[i]=Math.round(128+78*Math.sin(t*3+time*3)+25*Math.sin(t*7-time*2));
  }
}
