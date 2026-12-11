import { MAX_PARTICLES, PARTICLE_STEP, MAX_SUBSTEPS, boundedCount, seededRandom, SpatialHash } from "./pool";
import { targetPoint3D, rotatedTarget, type Shape, type Dimension } from "./formation";
export type { Shape, Dimension } from "./formation";
import type { Parameter } from "../../core/parameters";
import type { PointerSample } from "../../core/runtime";
const option=(value:string,en:string,th:string)=>({value,label:{en,th}});
export const particleSchema:readonly Parameter[]=[
  {id:"shape",kind:"select",label:{en:"Target shape",th:"รูปทรงเป้าหมาย"},initial:"sphere",options:[option("sphere","Sphere projection","ทรงกลม"),option("ring","Ring","วงแหวน"),option("spiral","Spiral","เกลียว"),option("grid","Grid","ตาราง"),option("torus","Torus","ทอรัส"),option("cube","Cube","ลูกบาศก์"),option("helix","DNA helix","เกลียวคู่ DNA"),option("galaxy","Galaxy","กาแล็กซี"),option("cylinder","Cylinder","ทรงกระบอก"),option("cone","Cone","กรวย")]},
  {id:"dimension",kind:"select",label:{en:"Spatial dimension",th:"มิติการจำลอง"},initial:"2d",options:[option("2d","2D (legacy)","2 มิติ (เดิม)"),option("3d","True 3D","3 มิติจริง")]},
  {id:"navigationMode",kind:"select",label:{en:"Navigation mode",th:"โหมดควบคุม"},initial:"force",options:[option("force","Particle force","แรงต่ออนุภาค"),option("orbit","Orbit camera","หมุนกล้อง"),option("pan","Pan camera","เลื่อนกล้อง")]},
  {id:"cameraProjection",kind:"select",label:{en:"Camera projection",th:"มุมมองกล้อง"},initial:"perspective",options:[option("perspective","Perspective","เพอร์สเปกทีฟ"),option("orthographic","Orthographic","ออร์โทกราฟิก")]},
  {id:"cameraYaw",kind:"range",label:{en:"Camera yaw (°)",th:"มุมหมุนกล้อง (°)"},min:0,max:360,step:0.001,initial:24},
  {id:"cameraPitch",kind:"range",label:{en:"Camera pitch (°)",th:"มุมก้มเงยกล้อง (°)"},min:-85,max:85,step:0.001,initial:-16},
  {id:"cameraZoom",kind:"range",label:{en:"Camera zoom",th:"ซูมกล้อง"},min:0.5,max:3,step:0.001,initial:1},
  {id:"cameraPanX",kind:"range",label:{en:"Camera pan X",th:"เลื่อนกล้อง X"},min:-1,max:1,step:0.001,initial:0},
  {id:"cameraPanY",kind:"range",label:{en:"Camera pan Y",th:"เลื่อนกล้อง Y"},min:-1,max:1,step:0.001,initial:0},
  {id:"autoOrbit",kind:"toggle",label:{en:"Auto orbit",th:"หมุนกล้องอัตโนมัติ"},initial:false},
  {id:"orbitSpeed",kind:"range",label:{en:"Auto orbit speed (°/s)",th:"ความเร็วหมุนกล้อง (°/วินาที)"},min:-60,max:60,step:1,initial:12},
  {id:"depthAttenuation",kind:"toggle",label:{en:"Depth attenuation",th:"ลดขนาดและความทึบตามระยะ"},initial:true},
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
export type ParticleSettings={shape:Shape;spring:number;damping:number;force:number;radius:number;mode:"attract"|"repel";rotation:number;dimension?:Dimension};
export type ParticlePointer=PointerSample & {z?:number};
const TAU=Math.PI*2;
export function targetPoint(shape:Shape,i:number,count:number,rotation=0):[number,number]{
  const p=targetPoint3D(shape,i,count,"2d"),q=rotatedTarget(p.x-0.5,p.y-0.5,0,rotation,"2d");return [q.x,q.y];
}
export class ParticleField {
  private readonly positionsX=new Float32Array(MAX_PARTICLES);
  private readonly positionsY=new Float32Array(MAX_PARTICLES);
  private readonly positionsZ=new Float32Array(MAX_PARTICLES);
  private readonly velocityX=new Float32Array(MAX_PARTICLES);
  private readonly velocityY=new Float32Array(MAX_PARTICLES);
  private readonly velocityZ=new Float32Array(MAX_PARTICLES);
  private readonly baseX=new Float32Array(MAX_PARTICLES);
  private readonly baseY=new Float32Array(MAX_PARTICLES);
  private readonly baseZ=new Float32Array(MAX_PARTICLES);
  private active=0;
  private targetShape:Shape|undefined;
  private targetCount=0;
  private targetDimension:Dimension="2d";
  private accumulator=0;
  private readonly phase:Float32Array;
  private readonly grid=new SpatialHash();
  x:Float32Array; y:Float32Array; z:Float32Array; vx:Float32Array; vy:Float32Array; vz:Float32Array;
  get count(){return this.active;}
  constructor(count:number,shape:Shape,seed=1,dimension:Dimension="2d"){
    const random=seededRandom(seed);this.phase=new Float32Array(MAX_PARTICLES);
    for(let i=0;i<MAX_PARTICLES;i++)this.phase[i]=random()*TAU;
    this.x=this.positionsX.subarray(0,0);this.y=this.positionsY.subarray(0,0);this.z=this.positionsZ.subarray(0,0);
    this.vx=this.velocityX.subarray(0,0);this.vy=this.velocityY.subarray(0,0);this.vz=this.velocityZ.subarray(0,0);
    this.resize(count,shape,0,dimension);
  }
  private targets(shape:Shape,dimension:Dimension){
    if(this.targetShape===shape&&this.targetCount===this.active&&this.targetDimension===dimension)return;
    this.targetShape=shape;this.targetCount=this.active;this.targetDimension=dimension;
    for(let i=0;i<this.active;i++){
      const p=targetPoint3D(shape,i,this.active,dimension);
      this.baseX[i]=p.x-0.5;this.baseY[i]=p.y-0.5;this.baseZ[i]=p.z-0.5;
    }
  }
  resize(count:number,shape:Shape,rotation:number,dimension:Dimension="2d"){
    const n=boundedCount(count),old=this.active;
    if(n===old)return;
    this.active=n;
    this.x=this.positionsX.subarray(0,n);this.y=this.positionsY.subarray(0,n);this.z=this.positionsZ.subarray(0,n);
    this.vx=this.velocityX.subarray(0,n);this.vy=this.velocityY.subarray(0,n);this.vz=this.velocityZ.subarray(0,n);
    this.targets(shape,dimension);
    const angle=Number.isFinite(rotation)?rotation:0;
    for(let i=old;i<n;i++){
      const p=rotatedTarget(this.baseX[i],this.baseY[i],this.baseZ[i],angle,dimension);
      this.x[i]=p.x;this.y[i]=p.y;this.z[i]=p.z;
      this.vx[i]=0;this.vy[i]=0;this.vz[i]=0;
    }
  }
  snap(shape:Shape,rotation:number,dimension:Dimension="2d"){
    this.targets(shape,dimension);
    const angle=Number.isFinite(rotation)?rotation:0;
    for(let i=0;i<this.count;i++){
      const p=rotatedTarget(this.baseX[i],this.baseY[i],this.baseZ[i],angle,dimension);
      this.x[i]=p.x;this.y[i]=p.y;this.z[i]=p.z;
    }
    this.vx.fill(0);this.vy.fill(0);this.vz.fill(0);this.accumulator=0;
  }
  impulse(pointer:ParticlePointer,settings:ParticleSettings){
    if(!pointer.active||![pointer.x,pointer.y,settings.radius,settings.force].every(Number.isFinite)||settings.radius<=0)return;
    const radius=Math.min(0.5,settings.radius),force=Math.max(0,Math.min(3,settings.force));
    this.grid.rebuild(this.x,this.y,this.count);
    this.grid.query(this.x,this.y,pointer.x,pointer.y,radius,i=>{
      const dx=pointer.x-this.x[i],dy=pointer.y-this.y[i],dz=settings.dimension==="3d"?(Number.isFinite(pointer.z)?pointer.z!:0.5)-this.z[i]:0,d=Math.hypot(dx,dy,dz);
      if(d>=radius)return;
      const scale=(settings.mode==="attract"?1:-1)*force*(1-d/radius)*0.09;
      this.vx[i]=Math.max(-2,Math.min(2,this.vx[i]+scale*(d>1e-6?dx/d:Math.cos(this.phase[i]))));
      this.vy[i]=Math.max(-2,Math.min(2,this.vy[i]+scale*(d>1e-6?dy/d:Math.sin(this.phase[i]))));
      if(settings.dimension==="3d"&&d>1e-6)this.vz[i]=Math.max(-2,Math.min(2,this.vz[i]+scale*dz/d));
    });
  }
  step(dt:number,settings:ParticleSettings,pointer?:ParticlePointer){
    if(!Number.isFinite(dt)||dt<=0)return;
    this.accumulator+=Math.min(dt,0.05);
    const dimension=settings.dimension==="3d"?"3d":"2d";this.targets(settings.shape,dimension);
    const clamp=(v:number,min:number,max:number,fallback:number)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:fallback));
    const spring=clamp(settings.spring,0,20,8),damping=clamp(settings.damping,0,10,4),force=clamp(settings.force,0,3,1.5),radius=clamp(settings.radius,0.05,0.5,0.2);
    const angle=Number.isFinite(settings.rotation)?settings.rotation:0,c=Math.cos(angle),s=Math.sin(angle);
    const drag=Math.exp(-damping*PARTICLE_STEP),h=PARTICLE_STEP,active=pointer?.active&&Number.isFinite(pointer.x)&&Number.isFinite(pointer.y);
    for(let sub=0;this.accumulator+1e-10>=h&&sub<MAX_SUBSTEPS;sub++){
      this.accumulator=Math.max(0,this.accumulator-h);
      for(let i=0;i<this.count;i++){
        const tx=0.5+this.baseX[i]*c+(dimension==="3d"?this.baseZ[i]*s:-this.baseY[i]*s),ty=0.5+(dimension==="3d"?this.baseY[i]:this.baseX[i]*s+this.baseY[i]*c),tz=dimension==="3d"?0.5-this.baseX[i]*s+this.baseZ[i]*c:0.5;
        let ax=(tx-this.x[i])*spring,ay=(ty-this.y[i])*spring,az=(tz-this.z[i])*spring;
        if(active&&pointer){
          const dx=pointer.x-this.x[i],dy=pointer.y-this.y[i],dz=dimension==="3d"?(Number.isFinite(pointer.z)?pointer.z!:0.5)-this.z[i]:0,d2=dx*dx+dy*dy+dz*dz;
          if(d2>1e-12&&d2<radius*radius){const d=Math.sqrt(d2),scale=(settings.mode==="attract"?1:-1)*force*(1-d/radius)/d;ax+=dx*scale;ay+=dy*scale;az+=dz*scale;}
        }
        this.vx[i]=Math.max(-2,Math.min(2,(this.vx[i]+ax*h)*drag));
        this.vy[i]=Math.max(-2,Math.min(2,(this.vy[i]+ay*h)*drag));
        this.x[i]+=this.vx[i]*h;this.y[i]+=this.vy[i]*h;
        this.vz[i]=Math.max(-2,Math.min(2,(this.vz[i]+az*h)*drag));this.z[i]+=this.vz[i]*h;
        if(this.x[i]<0||this.x[i]>1){this.x[i]=Math.max(0,Math.min(1,this.x[i]));this.vx[i]*=-0.4;}
        if(this.y[i]<0||this.y[i]>1){this.y[i]=Math.max(0,Math.min(1,this.y[i]));this.vy[i]*=-0.4;}
        if(this.z[i]<0||this.z[i]>1){this.z[i]=Math.max(0,Math.min(1,this.z[i]));this.vz[i]*=-0.4;}
      }
    }
  }
}
