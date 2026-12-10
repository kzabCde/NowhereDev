import type { Parameter, Values } from "../../core/parameters";
const option=(value:string,en:string,th:string)=>({value,label:{en,th}});
export const gravitySchema:readonly Parameter[]=[
  {id:"tool",kind:"select",label:{en:"Interaction tool",th:"เครื่องมือโต้ตอบ"},initial:"spawn",options:[option("spawn","Spawn / fling new body","สร้าง / ขว้างวัตถุใหม่"),option("grab","Grab","จับลาก"),option("launch","Launch existing body","ขว้างวัตถุเดิม"),option("attract","Attract","ดึงดูด"),option("repel","Repel","ผลัก"),option("erase","Erase","ลบ"),option("wall","Draw wall","สร้างกำแพง"),option("wind","Wind impulse","แรงลม"),option("freeze","Freeze / unfreeze","ตรึง / ปลดตรึง")]},
  {id:"toolRadius",kind:"range",label:{en:"Tool radius",th:"รัศมีเครื่องมือ"},min:0.05,max:0.5,step:0.05,initial:0.2},
  {id:"toolStrength",kind:"range",label:{en:"Tool strength",th:"ความแรงเครื่องมือ"},min:0.2,max:3,step:0.1,initial:1},
  {id:"wallThickness",kind:"range",label:{en:"Wall thickness",th:"ความหนากำแพง"},min:0.01,max:0.05,step:0.005,initial:0.02},
  {id:"boundary",kind:"select",label:{en:"World boundary",th:"ขอบเขตโลก"},initial:"square",options:[option("square","Square","สี่เหลี่ยม"),option("circle","Circle","วงกลม"),option("triangle","Triangle","สามเหลี่ยม"),option("hexagon","Hexagon","หกเหลี่ยม"),option("wrap","Open / wrap","เปิด / วนขอบ")]},
  {id:"worldOrientation",kind:"range",label:{en:"Boundary orientation (°)",th:"มุมขอบเขต (°)"},min:0,max:360,step:5,initial:0},
  {id:"gravityDirection",kind:"range",label:{en:"Gravity direction (°)",th:"ทิศแรงโน้มถ่วง (°)"},min:0,max:360,step:5,initial:0},
  {id:"wind",kind:"range",label:{en:"Horizontal wind",th:"แรงลมแนวนอน"},min:-2,max:2,step:0.1,initial:0},
  {id:"obstacles",kind:"select",label:{en:"Obstacle layout",th:"รูปแบบสิ่งกีดขวาง"},initial:"none",options:[option("none","None","ไม่มี"),option("ramps","Ramps","ทางลาด"),option("pegs","Pegs","หมุด"),option("divider","Divider","กำแพงกั้น")]},
  {id:"gravity",kind:"range",label:{en:"Gravity",th:"แรงโน้มถ่วง"},min:-2,max:3,step:0.1,initial:1.4},
  {id:"restitution",kind:"range",label:{en:"Restitution",th:"ความเด้ง"},min:0,max:1,step:0.05,initial:0.75},
  {id:"friction",kind:"range",label:{en:"Contact friction",th:"แรงเสียดทาน"},min:0,max:1,step:0.05,initial:0.3},
  {id:"drag",kind:"range",label:{en:"Air drag",th:"แรงต้านอากาศ"},min:0,max:2,step:0.1,initial:0.1},
  {id:"radius",kind:"range",label:{en:"New body radius",th:"รัศมีวัตถุใหม่"},min:0.015,max:0.06,step:0.005,initial:0.03},
  {id:"limit",kind:"range",label:{en:"Body limit",th:"จำนวนวัตถุสูงสุด"},min:10,max:200,step:10,initial:60},
  {id:"shape",kind:"select",label:{en:"Object shape",th:"รูปทรงวัตถุ"},initial:"circle",options:[option("circle","Circle","วงกลม"),option("square","Square","สี่เหลี่ยมจัตุรัส"),option("triangle","Triangle","สามเหลี่ยม"),option("rectangle","Rectangle","สี่เหลี่ยมผืนผ้า"),option("pentagon","Pentagon","ห้าเหลี่ยม"),option("hexagon","Hexagon","หกเหลี่ยม"),option("star","Star","ดาว"),option("capsule","Capsule","แคปซูล"),option("diamond","Diamond","สี่เหลี่ยมข้าวหลามตัด"),option("random","Random","สุ่ม")]},
  {id:"randomSize",kind:"toggle",label:{en:"Random new body size",th:"สุ่มขนาดวัตถุใหม่"},initial:false},
  {id:"density",kind:"range",label:{en:"Density multiplier",th:"ตัวคูณความหนาแน่น"},min:0.25,max:4,step:0.25,initial:1},
  {id:"rotation",kind:"toggle",label:{en:"Allow rotation",th:"อนุญาตการหมุน"},initial:true},
  {id:"spin",kind:"range",label:{en:"Initial spin (rad/s)",th:"ความเร็วหมุนเริ่มต้น (rad/s)"},min:-12,max:12,step:1,initial:0},
  {id:"shapeInheritance",kind:"select",label:{en:"Child shape",th:"รูปทรงลูก"},initial:"parent",options:[option("parent","Inherit parent","ตามแม่"),option("selected","Selected shape","รูปทรงที่เลือก"),option("random","Random","สุ่ม")]},
  {id:"centralAttraction",kind:"range",label:{en:"Central attraction",th:"แรงดึงดูดศูนย์กลาง"},min:0,max:3,step:0.1,initial:0},
  {id:"fragmentation",kind:"toggle",label:{en:"Fragment parent on collision",th:"แตกวัตถุต้นกำเนิดเมื่อชน"},initial:false},
  {id:"multiply",kind:"toggle",label:{en:"Multiply on collision",th:"เพิ่มวัตถุเมื่อชน"},initial:false},
  {id:"spawnTrigger",kind:"select",label:{en:"Spawn trigger",th:"เหตุการณ์สร้างวัตถุ"},initial:"wall",options:[option("wall","Wall bounce","ชนกำแพง"),option("body","Body collision","ชนวัตถุ"),option("both","Both","ทั้งสอง")]},
  {id:"spawnAmount",kind:"range",label:{en:"New bodies per collision",th:"วัตถุใหม่ต่อการชน"},min:1,max:5,step:1,initial:1},
  {id:"spawnChance",kind:"range",label:{en:"Spawn chance (%)",th:"โอกาสสร้าง (%)"},min:0,max:100,step:5,initial:100},
  {id:"collisionCooldown",kind:"range",label:{en:"Collision cooldown (s)",th:"เวลาพักการชน (วินาที)"},min:0.1,max:3,step:0.1,initial:0.3},
  {id:"minimumImpact",kind:"range",label:{en:"Minimum impact",th:"ความเร็วกระแทกขั้นต่ำ"},min:0.05,max:3,step:0.05,initial:0.2},
  {id:"generationLimit",kind:"range",label:{en:"Generation limit",th:"รุ่นสูงสุด"},min:0,max:12,step:1,initial:5},
  {id:"childScale",kind:"range",label:{en:"Child radius scale",th:"สัดส่วนขนาดวัตถุใหม่"},min:0.5,max:1,step:0.05,initial:0.8},
  {id:"childSpeed",kind:"range",label:{en:"Child launch speed",th:"ความเร็ววัตถุใหม่"},min:0,max:2,step:0.1,initial:0.8},
  {id:"renderQuality",kind:"select",label:{en:"Render quality",th:"คุณภาพการแสดงผล"},initial:"auto",options:[option("auto","Auto (adaptive)","อัตโนมัติ"),option("high","High","สูง"),option("low","Low","ต่ำ")]},
  {id:"showHud",kind:"toggle",label:{en:"Canvas counters",th:"ตัวนับบนภาพ"},initial:true},
  {id:"visualStyle",kind:"select",label:{en:"Visual style",th:"สไตล์ภาพ"},initial:"outline",options:[option("outline","Outline","เส้นขอบ"),option("solid","Solid","ทึบ"),option("neon","Neon","นีออน"),option("gradient","Gradient","ไล่สี"),option("glass","Glass","แก้ว"),option("trail","Trail","รอยเคลื่อนที่")]},
  {id:"colorBehavior",kind:"select",label:{en:"Color behavior",th:"พฤติกรรมสี"},initial:"alternating",options:[option("alternating","Alternating","สลับสี"),option("birth","Random at birth","สุ่มเมื่อเกิด"),option("impact","Change on collision","เปลี่ยนเมื่อชน"),option("speed","By speed","ตามความเร็ว"),option("generation","By generation","ตามรุ่น")]},
  {id:"strokeWidth",kind:"range",label:{en:"Stroke width",th:"ความหนาเส้น"},min:0.5,max:4,step:0.1,initial:1.4},
  {id:"bodyOpacity",kind:"range",label:{en:"Body opacity",th:"ความทึบวัตถุ"},min:0.1,max:1,step:0.1,initial:1},
  {id:"glowStrength",kind:"range",label:{en:"Glow strength",th:"ความสว่างเรืองแสง"},min:0,max:16,step:1,initial:8},
  {id:"showTrails",kind:"toggle",label:{en:"Motion trails",th:"รอยเคลื่อนที่"},initial:false},
  {id:"trailLength",kind:"range",label:{en:"Trail samples",th:"จำนวนจุดรอยเคลื่อนที่"},min:4,max:24,step:1,initial:12},
  {id:"showGrid",kind:"toggle",label:{en:"World grid",th:"ตารางโลก"},initial:true},
  {id:"palette",kind:"select",label:{en:"Palette",th:"ชุดสี"},initial:"mono",options:[option("mono","Monochrome","ขาวดำ"),option("cyan","Ice cyan","ฟ้า"),option("amber","Amber","อำพัน")]},
  {id:"vectors",kind:"toggle",label:{en:"Velocity vectors",th:"แสดงเวกเตอร์ความเร็ว"},initial:false},
];
export type GravitySettings={gravity:number;restitution:number;friction:number;drag:number};
export const FIXED_STEP=1/120;
export const MAX_BODIES=200;
export const DEFAULT_GRAVITY:GravitySettings={gravity:1.4,restitution:0.75,friction:0.3,drag:0.1};
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export type MultiplicationSettings={
  enabled:boolean;trigger:"wall"|"body"|"both";amount:number;chance:number;cooldown:number;
  minimumImpact:number;generationLimit:number;childScale:number;childSpeed:number;limit:number;
};
export const DEFAULT_MULTIPLICATION:MultiplicationSettings={
  enabled:false,trigger:"wall",amount:1,chance:100,cooldown:0.3,minimumImpact:0.2,
  generationLimit:5,childScale:0.8,childSpeed:0.8,limit:60,
};
function finiteBound(value:unknown,min:number,max:number,fallback:number){
  return typeof value==="number"&&Number.isFinite(value)?clamp(value,min,max):fallback;
}
export function multiplicationSettings(raw:Partial<MultiplicationSettings>):MultiplicationSettings{
  const d=DEFAULT_MULTIPLICATION;
  return {
    enabled:raw.enabled===true,trigger:raw.trigger==="body"||raw.trigger==="both"?raw.trigger:"wall",
    amount:Math.floor(finiteBound(raw.amount,1,5,d.amount)),chance:finiteBound(raw.chance,0,100,d.chance),
    cooldown:finiteBound(raw.cooldown,0.1,3,d.cooldown),minimumImpact:finiteBound(raw.minimumImpact,0.05,3,d.minimumImpact),
    generationLimit:Math.floor(finiteBound(raw.generationLimit,0,12,d.generationLimit)),
    childScale:finiteBound(raw.childScale,0.5,1,d.childScale),childSpeed:finiteBound(raw.childSpeed,0,2,d.childSpeed),
    limit:Math.floor(finiteBound(raw.limit,1,MAX_BODIES,d.limit)),
  };
}
export function multiplicationFromValues(values:Values):MultiplicationSettings{
  return multiplicationSettings({
    enabled:values.multiply===true,trigger:values.spawnTrigger as MultiplicationSettings["trigger"],
    amount:Number(values.spawnAmount),chance:Number(values.spawnChance),cooldown:Number(values.collisionCooldown),
    minimumImpact:Number(values.minimumImpact),generationLimit:Number(values.generationLimit),
    childScale:Number(values.childScale),childSpeed:Number(values.childSpeed),limit:Number(values.limit),
  });
}
export function roomCoordinates(x:number,y:number,width:number,height:number):[number,number]{
  const side=Math.max(1,Math.min(width,height)*0.9);
  return [clamp((x*width-(width-side)/2)/side,0,1),clamp((y*height-(height-side)/2)/side,0,1)];
}
