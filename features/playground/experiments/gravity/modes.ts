import type { LocalizedText } from "@/components/providers/LanguageProvider";
import type { Values } from "../../core/parameters";
export const gravityScenarios:readonly {id:string;label:LocalizedText;values:Values}[]=[
  {id:"classic",label:{en:"Classic gravity",th:"แรงโน้มถ่วงคลาสสิก"},values:{}},
  {id:"multiply",label:{en:"Multiply on bounce",th:"เพิ่มจำนวนเมื่อเด้ง"},values:{multiply:true,boundary:"circle",restitution:0.95,drag:0,limit:100,spawnAmount:2,minimumImpact:0.15,childScale:0.75}},
  {id:"attraction",label:{en:"Gravity attraction",th:"แรงดึงดูดศูนย์กลาง"},values:{gravity:0,centralAttraction:2,boundary:"circle",drag:0.2,tool:"attract",visualStyle:"trail"}},
  {id:"zero",label:{en:"Zero gravity",th:"ไร้แรงโน้มถ่วง"},values:{gravity:0,drag:0,restitution:1,boundary:"wrap",shape:"random"}},
  {id:"fragment",label:{en:"Fragmentation",th:"แตกเป็นชิ้น"},values:{multiply:true,fragmentation:true,spawnTrigger:"both",spawnAmount:3,minimumImpact:0.45,childScale:0.6,radius:0.06,limit:100,restitution:0.85}},
  {id:"obstacles",label:{en:"Obstacle sandbox",th:"สนามสิ่งกีดขวาง"},values:{obstacles:"ramps",tool:"wall",shape:"random",restitution:0.85}},
];
