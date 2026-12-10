import type { Parameter } from "../../core/parameters";
const option=(value:string,en:string,th:string)=>({value,label:{en,th}});
export const materialSchema:readonly Parameter[]=[
  {id:"material",kind:"select",label:{en:"Material",th:"วัสดุ"},initial:"chrome",options:[option("chrome","Chrome","โครเมียม"),option("glass","Glass","แก้ว"),option("holo","Holographic","โฮโลกราฟิก"),option("matte","Matte","ผิวด้าน")]},
  {id:"roughness",kind:"range",label:{en:"Roughness",th:"ความหยาบ"},min:0,max:1,step:0.05,initial:0.2},
  {id:"metallic",kind:"range",label:{en:"Metallic",th:"ความเป็นโลหะ"},min:0,max:1,step:0.05,initial:0.9},
  {id:"ior",kind:"range",label:{en:"Index of refraction",th:"ดัชนีหักเห"},min:1.05,max:2.4,step:0.05,initial:1.5},
  {id:"light",kind:"range",label:{en:"Light intensity",th:"ความเข้มแสง"},min:0.2,max:2,step:0.1,initial:1},
  {id:"angle",kind:"range",label:{en:"Environment angle",th:"มุมสภาพแวดล้อม"},min:0,max:360,step:1,initial:35},
  {id:"speed",kind:"range",label:{en:"Rotation speed",th:"ความเร็วการหมุน"},min:0,max:2,step:0.1,initial:0.4},
  {id:"quality",kind:"select",label:{en:"Render resolution",th:"ความละเอียด"},initial:"144",options:[option("96","Low · 96","ต่ำ · 96"),option("144","Balanced · 144","สมดุล · 144"),option("192","High · 192","สูง · 192")]},
  {id:"grid",kind:"toggle",label:{en:"Background grid",th:"เส้นตาราง"},initial:true},
];
export type MaterialSettings={material:string;roughness:number;metallic:number;ior:number;light:number;angle:number};
export type RGB=[number,number,number];
const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export function fresnel(cosine:number,ior:number){
  const f0=((ior-1)/(ior+1))**2;
  return f0+(1-f0)*(1-clamp(cosine))**5;
}
// Procedural studio environment; increasing roughness broadens the light bands.
function environment(x:number,y:number,z:number,angle:number,rough:number):number{
  const a=x*Math.cos(angle)-z*Math.sin(angle);
  const b=x*Math.sin(angle)+z*Math.cos(angle);
  const band=Math.exp(-(((a+0.35)/(0.12+rough*0.65))**2));
  const rim=Math.exp(-(((b-0.7)/(0.09+rough*0.4))**2));
  const horizon=0.5+0.5*Math.tanh(y*(7-rough*5));
  return 0.06+0.38*horizon+0.85*band+0.45*rim;
}
export function shadeSphere(x:number,y:number,s:MaterialSettings):RGB|null{
  const r2=x*x+y*y;if(r2>1)return null;
  const z=Math.sqrt(Math.max(0,1-r2)),rough=clamp(s.roughness),metal=clamp(s.metallic),light=clamp(s.light,0,2);
  const angle=s.angle,rx=2*z*x,ry=2*z*y,rz=2*z*z-1;
  const env=environment(rx,ry,rz,angle,rough);
  const diffuse=Math.max(0,x*(-0.48)+y*0.6+z*0.64);
  const rim=(1-z)**3;
  let rgb:RGB;
  if(s.material==="glass"){
    // Snell refraction at the front surface; stylized transmission through studio backdrop.
    const eta=1/clamp(s.ior,1.05,2.4),k=1-eta*eta*(1-z*z);
    const f=eta*z-Math.sqrt(Math.max(0,k));
    const tx=f*x,ty=f*y,tz=-eta+f*z;
    const transmitted=environment(tx,ty,tz,angle+1.1,rough);
    const reflect=fresnel(z,s.ior);
    const value=mix(transmitted*0.72,env,reflect)+rim*0.12;
    rgb=[value*0.78,value*0.94,value*1.06];
  }else if(s.material==="holo"){
    const phase=5*(1-z)+2.2*rx+angle;
    const base=0.15+0.55*env+0.15*diffuse;
    rgb=[0,2.094395,4.18879].map(offset=>base*(0.55+0.45*Math.cos(phase+offset))+rim*0.25) as RGB;
    rgb=rgb.map(v=>mix(v,diffuse*0.5+0.12,rough*0.7)) as RGB;
  }else{
    const m=s.material==="matte"?metal*0.2:metal;
    const value=mix(0.10+diffuse*0.65,env,m)*(1-rough*0.15)+rim*0.11;
    rgb=[value*0.98,value,value*1.02];
  }
  // Simple exposure and gamma mapping, not a calibrated PBR renderer.
  return rgb.map(c=>Math.round(255*Math.pow(clamp(1-Math.exp(-Math.max(0,c)*light*1.6)),1/2.2))) as RGB;
}
