import type { Parameter } from "../../core/parameters";
import type { PointerSample } from "../../core/runtime";
const option=(value:string,en:string,th:string)=>({value,label:{en,th}});
export const particleSchema:readonly Parameter[]=[
  {id:"shape",kind:"select",label:{en:"Target shape",th:"รูปทรงเป้าหมาย"},initial:"sphere",options:[option("sphere","Sphere projection","ทรงกลม"),option("ring","Ring","วงแหวน"),option("spiral","Spiral","เกลียว"),option("grid","Grid","ตาราง")]},
  {id:"count",kind:"range",label:{en:"Particles",th:"จำนวนอนุภาค"},min:100,max:3000,step:100,initial:1000},
  {id:"mode",kind:"select",label:{en:"Pointer force",th:"แรงจากตัวชี้"},initial:"repel",options:[option("attract","Attract","ดึงดูด"),option("repel","Repel","ผลัก")]},
  {id:"force",kind:"range",label:{en:"Force strength",th:"ความแรง"},min:0.1,max:3,step:0.1,initial:1.5},
  {id:"radius",kind:"range",label:{en:"Influence radius",th:"รัศมีอิทธิพล"},min:0.05,max:0.5,step:0.025,initial:0.2},
  {id:"spring",kind:"range",label:{en:"Shape cohesion",th:"แรงคืนรูป"},min:1,max:20,step:1,initial:8},
  {id:"damping",kind:"range",label:{en:"Damping",th:"แรงหน่วง"},min:1,max:10,step:0.5,initial:4},
  {id:"speed",kind:"range",label:{en:"Rotation speed",th:"ความเร็วหมุน"},min:0,max:2,step:0.1,initial:0.3},
  {id:"size",kind:"range",label:{en:"Particle size",th:"ขนาดอนุภาค"},min:0.5,max:3,step:0.25,initial:1.25},
  {id:"trail",kind:"toggle",label:{en:"Motion trails",th:"รอยการเคลื่อนไหว"},initial:false},
  {id:"palette",kind:"select",label:{en:"Palette",th:"ชุดสี"},initial:"mono",options:[option("mono","Monochrome","ขาวดำ"),option("cyan","Ice cyan","ฟ้า"),option("amber","Amber","อำพัน")]},
];
export type Shape="sphere"|"ring"|"spiral"|"grid";
export type ParticleSettings={shape:Shape;spring:number;damping:number;force:number;radius:number;mode:"attract"|"repel";rotation:number};
const TAU=Math.PI*2;
export function targetPoint(shape:Shape,i:number,count:number,rotation=0):[number,number]{
  const t=(i+0.5)/count,a=i*2.399963229728653;
  let x:number,y:number;
  switch(shape){
    case "ring": x=0.36*Math.cos(t*TAU);y=0.36*Math.sin(t*TAU);break;
    case "spiral": x=0.4*Math.sqrt(t)*Math.cos(t*TAU*4);y=0.4*Math.sqrt(t)*Math.sin(t*TAU*4);break;
    case "grid": {const cols=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/cols);x=((i%cols+0.5)/cols-0.5)*0.72;y=((Math.floor(i/cols)+0.5)/rows-0.5)*0.72;break;}
    default: {const z=1-2*t,r=Math.sqrt(Math.max(0,1-z*z));x=0.4*r*Math.cos(a);y=0.4*z;break;}
  }
  return [0.5+x*Math.cos(rotation)-y*Math.sin(rotation),0.5+x*Math.sin(rotation)+y*Math.cos(rotation)];
}
export class ParticleField {
  readonly count:number;
  readonly x:Float32Array;readonly y:Float32Array;readonly vx:Float32Array;readonly vy:Float32Array;
  constructor(count:number,shape:Shape){
    this.count=Math.max(1,Math.min(3000,Math.floor(Number.isFinite(count)?count:1000)));
    this.x=new Float32Array(this.count);this.y=new Float32Array(this.count);this.vx=new Float32Array(this.count);this.vy=new Float32Array(this.count);
    this.snap(shape,0);
  }
  snap(shape:Shape,rotation:number){
    for(let i=0;i<this.count;i++){const [x,y]=targetPoint(shape,i,this.count,rotation);this.x[i]=x;this.y[i]=y;}
    this.vx.fill(0);this.vy.fill(0);
  }
  impulse(pointer:PointerSample,settings:ParticleSettings){
    if(!pointer.active)return;
    for(let i=0;i<this.count;i++){
      const dx=pointer.x-this.x[i],dy=pointer.y-this.y[i],d=Math.hypot(dx,dy);
      if(d>=settings.radius)continue;
      const dir=settings.mode==="attract"?1:-1,scale=dir*settings.force*(1-d/settings.radius)*0.09;
      const a=i*2.399963229728653;
      this.vx[i]+=scale*(d>1e-6?dx/d:Math.cos(a));this.vy[i]+=scale*(d>1e-6?dy/d:Math.sin(a));
    }
  }
  step(dt:number,settings:ParticleSettings,pointer?:PointerSample){
    if(!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,0.05);
    const drag=Math.exp(-settings.damping*dt);
    for(let i=0;i<this.count;i++){
      const [tx,ty]=targetPoint(settings.shape,i,this.count,settings.rotation);
      let ax=(tx-this.x[i])*settings.spring,ay=(ty-this.y[i])*settings.spring;
      if(pointer?.active){
        const dx=pointer.x-this.x[i],dy=pointer.y-this.y[i],d=Math.hypot(dx,dy);
        if(d>1e-6&&d<settings.radius){
          const scale=(settings.mode==="attract"?1:-1)*settings.force*(1-d/settings.radius)/d;
          ax+=dx*scale;ay+=dy*scale;
        }
      }
      this.vx[i]=Math.max(-2,Math.min(2,(this.vx[i]+ax*dt)*drag));
      this.vy[i]=Math.max(-2,Math.min(2,(this.vy[i]+ay*dt)*drag));
      this.x[i]+=this.vx[i]*dt;this.y[i]+=this.vy[i]*dt;
      if(this.x[i]<0||this.x[i]>1){this.x[i]=Math.max(0,Math.min(1,this.x[i]));this.vx[i]*=-0.4;}
      if(this.y[i]<0||this.y[i]>1){this.y[i]=Math.max(0,Math.min(1,this.y[i]));this.vy[i]*=-0.4;}
    }
  }
}
