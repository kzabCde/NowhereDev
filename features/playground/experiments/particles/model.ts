import { MAX_PARTICLES, PARTICLE_STEP, MAX_SUBSTEPS, boundedCount, seededRandom, SpatialHash } from "./pool";
import type { Parameter } from "../../core/parameters";
import type { PointerSample } from "../../core/runtime";
const option=(value:string,en:string,th:string)=>({value,label:{en,th}});
export const particleSchema:readonly Parameter[]=[
  {id:"shape",kind:"select",label:{en:"Target shape",th:"รูปทรงเป้าหมาย"},initial:"sphere",options:[option("sphere","Sphere projection","ทรงกลม"),option("ring","Ring","วงแหวน"),option("spiral","Spiral","เกลียว"),option("grid","Grid","ตาราง")]},
  {id:"count",kind:"range",label:{en:"Particles",th:"จำนวนอนุภาค"},min:100,max:MAX_PARTICLES,step:100,initial:1000},
  {id:"renderBackend",kind:"select",label:{en:"Render backend",th:"ระบบแสดงผล"},initial:"auto",options:[option("auto","Auto / WebGL2","อัตโนมัติ / WebGL2"),option("canvas","Canvas 2D","Canvas 2D")]},
  {id:"renderQuality",kind:"select",label:{en:"Particle quality",th:"คุณภาพอนุภาค"},initial:"auto",options:[option("auto","Auto","อัตโนมัติ"),option("low","Low (5,000)","ต่ำ (5,000)"),option("balanced","Balanced (15,000)","สมดุล (15,000)"),option("high","High (30,000)","สูง (30,000)")]},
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
  private readonly positionsX=new Float32Array(MAX_PARTICLES);
  private readonly positionsY=new Float32Array(MAX_PARTICLES);
  private readonly velocityX=new Float32Array(MAX_PARTICLES);
  private readonly velocityY=new Float32Array(MAX_PARTICLES);
  private readonly baseX=new Float32Array(MAX_PARTICLES);
  private readonly baseY=new Float32Array(MAX_PARTICLES);
  private active=0;
  private targetShape:Shape|undefined;
  private targetCount=0;
  private accumulator=0;
  private readonly phase:Float32Array;
  private readonly grid=new SpatialHash();
  x:Float32Array; y:Float32Array; vx:Float32Array; vy:Float32Array;
  get count(){return this.active;}
  constructor(count:number,shape:Shape,seed=1){
    const random=seededRandom(seed);this.phase=new Float32Array(MAX_PARTICLES);
    for(let i=0;i<MAX_PARTICLES;i++)this.phase[i]=random()*TAU;
    this.x=this.positionsX.subarray(0,0);this.y=this.positionsY.subarray(0,0);
    this.vx=this.velocityX.subarray(0,0);this.vy=this.velocityY.subarray(0,0);
    this.resize(count,shape,0);
  }
  private targets(shape:Shape){
    if(this.targetShape===shape&&this.targetCount===this.active)return;
    this.targetShape=shape;this.targetCount=this.active;
    for(let i=0;i<this.active;i++){
      const p=targetPoint(shape,i,this.active);
      this.baseX[i]=p[0]-0.5;this.baseY[i]=p[1]-0.5;
    }
  }
  resize(count:number,shape:Shape,rotation:number){
    const n=boundedCount(count),old=this.active;
    if(n===old)return;
    this.active=n;
    this.x=this.positionsX.subarray(0,n);this.y=this.positionsY.subarray(0,n);
    this.vx=this.velocityX.subarray(0,n);this.vy=this.velocityY.subarray(0,n);
    this.targets(shape);
    const c=Math.cos(rotation),s=Math.sin(rotation);
    for(let i=old;i<n;i++){
      this.x[i]=0.5+this.baseX[i]*c-this.baseY[i]*s;
      this.y[i]=0.5+this.baseX[i]*s+this.baseY[i]*c;
      this.vx[i]=0;this.vy[i]=0;
    }
  }
  snap(shape:Shape,rotation:number){
    this.targets(shape);
    const c=Math.cos(rotation),s=Math.sin(rotation);
    for(let i=0;i<this.count;i++){
      this.x[i]=0.5+this.baseX[i]*c-this.baseY[i]*s;
      this.y[i]=0.5+this.baseX[i]*s+this.baseY[i]*c;
    }
    this.vx.fill(0);this.vy.fill(0);this.accumulator=0;
  }
  impulse(pointer:PointerSample,settings:ParticleSettings){
    if(!pointer.active||![pointer.x,pointer.y,settings.radius,settings.force].every(Number.isFinite)||settings.radius<=0)return;
    const radius=Math.min(0.5,settings.radius),force=Math.max(0,Math.min(3,settings.force));
    this.grid.rebuild(this.x,this.y,this.count);
    this.grid.query(this.x,this.y,pointer.x,pointer.y,radius,i=>{
      const dx=pointer.x-this.x[i],dy=pointer.y-this.y[i],d=Math.hypot(dx,dy);
      const scale=(settings.mode==="attract"?1:-1)*force*(1-d/radius)*0.09;
      this.vx[i]=Math.max(-2,Math.min(2,this.vx[i]+scale*(d>1e-6?dx/d:Math.cos(this.phase[i]))));
      this.vy[i]=Math.max(-2,Math.min(2,this.vy[i]+scale*(d>1e-6?dy/d:Math.sin(this.phase[i]))));
    });
  }
  step(dt:number,settings:ParticleSettings,pointer?:PointerSample){
    if(!Number.isFinite(dt)||dt<=0)return;
    this.accumulator+=Math.min(dt,0.05);
    this.targets(settings.shape);
    const clamp=(v:number,min:number,max:number,fallback:number)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:fallback));
    const spring=clamp(settings.spring,0,20,8),damping=clamp(settings.damping,0,10,4),force=clamp(settings.force,0,3,1.5),radius=clamp(settings.radius,0.05,0.5,0.2);
    const angle=Number.isFinite(settings.rotation)?settings.rotation:0,c=Math.cos(angle),s=Math.sin(angle);
    const drag=Math.exp(-damping*PARTICLE_STEP),h=PARTICLE_STEP,active=pointer?.active&&Number.isFinite(pointer.x)&&Number.isFinite(pointer.y);
    for(let sub=0;this.accumulator+1e-10>=h&&sub<MAX_SUBSTEPS;sub++){
      this.accumulator=Math.max(0,this.accumulator-h);
      for(let i=0;i<this.count;i++){
        const tx=0.5+this.baseX[i]*c-this.baseY[i]*s,ty=0.5+this.baseX[i]*s+this.baseY[i]*c;
        let ax=(tx-this.x[i])*spring,ay=(ty-this.y[i])*spring;
        if(active&&pointer){
          const dx=pointer.x-this.x[i],dy=pointer.y-this.y[i],d2=dx*dx+dy*dy;
          if(d2>1e-12&&d2<radius*radius){const d=Math.sqrt(d2),scale=(settings.mode==="attract"?1:-1)*force*(1-d/radius)/d;ax+=dx*scale;ay+=dy*scale;}
        }
        this.vx[i]=Math.max(-2,Math.min(2,(this.vx[i]+ax*h)*drag));
        this.vy[i]=Math.max(-2,Math.min(2,(this.vy[i]+ay*h)*drag));
        this.x[i]+=this.vx[i]*h;this.y[i]+=this.vy[i]*h;
        if(this.x[i]<0||this.x[i]>1){this.x[i]=Math.max(0,Math.min(1,this.x[i]));this.vx[i]*=-0.4;}
        if(this.y[i]<0||this.y[i]>1){this.y[i]=Math.max(0,Math.min(1,this.y[i]));this.vy[i]*=-0.4;}
      }
    }
  }
}
