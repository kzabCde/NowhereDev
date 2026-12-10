import type { Parameter } from "../../core/parameters";
const option=(value:string,en:string,th:string)=>({value,label:{en,th}});
export const gravitySchema:readonly Parameter[]=[
  {id:"gravity",kind:"range",label:{en:"Gravity",th:"แรงโน้มถ่วง"},min:-2,max:3,step:0.1,initial:1.4},
  {id:"restitution",kind:"range",label:{en:"Restitution",th:"ความเด้ง"},min:0,max:1,step:0.05,initial:0.75},
  {id:"friction",kind:"range",label:{en:"Contact friction",th:"แรงเสียดทาน"},min:0,max:1,step:0.05,initial:0.3},
  {id:"drag",kind:"range",label:{en:"Air drag",th:"แรงต้านอากาศ"},min:0,max:2,step:0.1,initial:0.1},
  {id:"radius",kind:"range",label:{en:"New body radius",th:"รัศมีวัตถุใหม่"},min:0.015,max:0.06,step:0.005,initial:0.03},
  {id:"limit",kind:"range",label:{en:"Body limit",th:"จำนวนวัตถุสูงสุด"},min:10,max:100,step:10,initial:60},
  {id:"palette",kind:"select",label:{en:"Palette",th:"ชุดสี"},initial:"mono",options:[option("mono","Monochrome","ขาวดำ"),option("cyan","Ice cyan","ฟ้า"),option("amber","Amber","อำพัน")]},
  {id:"vectors",kind:"toggle",label:{en:"Velocity vectors",th:"แสดงเวกเตอร์ความเร็ว"},initial:false},
];
export type GravitySettings={gravity:number;restitution:number;friction:number;drag:number};
export const FIXED_STEP=1/120;
export const MAX_BODIES=100;
export const DEFAULT_GRAVITY:GravitySettings={gravity:1.4,restitution:0.75,friction:0.3,drag:0.1};
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export function roomCoordinates(x:number,y:number,width:number,height:number):[number,number]{
  const side=Math.max(1,Math.min(width,height)*0.9);
  return [clamp((x*width-(width-side)/2)/side,0,1),clamp((y*height-(height-side)/2)/side,0,1)];
}
