import { MAX_PARTICLES, PARTICLE_STEP, MAX_SUBSTEPS, boundedCount, seededRandom, SpatialHash } from "./pool";
import { MAX_FORCE_POINT_TEXT } from "./forcePoints";
import { normalizeForce, prepareForce, accumulateForce, limitAcceleration, type ForceType, type ForceConfig, type ForceSource } from "./forces";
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
  {id:"mode",kind:"select",label:{en:"Pointer force",th:"แรงจากตัวชี้"},initial:"repel",options:[option("attract","Attract","ดึงดูด"),option("repel","Repel","ผลัก"),option("vortex","Vortex","แรงหมุน"),option("turbulence","Turbulence","แรงปั่นป่วน"),option("wind","Directional wind","แรงลมตามทิศ"),option("gravity","Local gravity","แรงดึงดูดแบบแรงโน้มถ่วง")]},
  {id:"force",kind:"range",label:{en:"Force strength",th:"ความแรง"},min:0.1,max:3,step:0.1,initial:1.5},
  {id:"radius",kind:"range",label:{en:"Influence radius",th:"รัศมีอิทธิพล"},min:0.05,max:0.5,step:0.025,initial:0.2},
  {id:"forceFalloff",kind:"select",label:{en:"Force falloff",th:"รูปแบบการลดแรง"},initial:"linear",options:[option("linear","Linear","เชิงเส้น"),option("smooth","Smooth","นุ่มนวล"),option("quadratic","Quadratic","กำลังสอง"),option("constant","Constant","คงที่")]},
  {id:"forceAzimuth",kind:"range",label:{en:"Force azimuth (°)",th:"มุมทิศแรง (°)"},min:0,max:360,step:5,initial:0},
  {id:"forceElevation",kind:"range",label:{en:"Force elevation (°)",th:"มุมยกแรง (°)"},min:-90,max:90,step:5,initial:0},
  {id:"forcePoints",kind:"text",label:{en:"Force point data",th:"ข้อมูลสนามแรง"},maxLength:MAX_FORCE_POINT_TEXT,initial:"[]"},
  {id:"showForcePoints",kind:"toggle",label:{en:"Show force points",th:"แสดงสนามแรง"},initial:true},
  {id:"centralGravity",kind:"range",label:{en:"Central gravity",th:"แรงโน้มถ่วงศูนย์กลาง"},min:0,max:3,step:0.1,initial:0},
  {id:"spring",kind:"range",label:{en:"Shape cohesion",th:"แรงคืนรูป"},min:0,max:20,step:1,initial:8},
  {id:"damping",kind:"range",label:{en:"Damping",th:"แรงหน่วง"},min:1,max:10,step:0.5,initial:4},
  {id:"speed",kind:"range",label:{en:"Rotation speed",th:"ความเร็วหมุน"},min:0,max:2,step:0.1,initial:0.3},
  {id:"size",kind:"range",label:{en:"Particle size",th:"ขนาดอนุภาค"},min:0.5,max:3,step:0.25,initial:1.25},
  {id:"trail",kind:"toggle",label:{en:"Motion trails",th:"รอยการเคลื่อนไหว"},initial:false},
  {id:"palette",kind:"select",label:{en:"Palette",th:"ชุดสี"},initial:"mono",options:[option("mono","Monochrome","ขาวดำ"),option("cyan","Ice cyan","ฟ้า"),option("amber","Amber","อำพัน")]},
];
export type ParticleSettings={shape:Shape;spring:number;damping:number;force:number;radius:number;mode:ForceType;rotation:number;dimension?:Dimension;forceConfig?:ForceConfig;centralGravity?:number;forcePoints?:readonly ForceSource[]};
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
  private simulationTime=0;
  private readonly acceleration={x:0,y:0,z:0};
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
    this.vx.fill(0);this.vy.fill(0);this.vz.fill(0);this.accumulator=0;this.simulationTime=0;
  }
  impulse(pointer:ParticlePointer,settings:ParticleSettings){
    if(!pointer.active||![pointer.x,pointer.y,settings.radius,settings.force].every(Number.isFinite)||settings.radius<=0)return;
    const dimension=settings.dimension==="3d"?"3d":"2d",cfg=normalizeForce(settings.forceConfig??{type:settings.mode,strength:settings.force,radius:settings.radius});
    const source=prepareForce({...cfg,x:pointer.x,y:pointer.y,z:pointer.z??0.5},dimension),out=this.acceleration;
    this.grid.rebuild(this.x,this.y,this.count);
    this.grid.query(this.x,this.y,source.x,source.y,source.radius,i=>{
      out.x=out.y=out.z=0;
      accumulateForce(out,source,this.x[i],this.y[i],this.z[i],this.simulationTime,dimension);
      if(cfg.type==="repel"&&Math.hypot(source.x-this.x[i],source.y-this.y[i],dimension==="3d"?source.z-this.z[i]:0)<1e-6){
        out.x=cfg.strength*Math.cos(this.phase[i]);out.y=cfg.strength*Math.sin(this.phase[i]);
      }
      this.vx[i]=Math.max(-2,Math.min(2,this.vx[i]+out.x*0.09));
      this.vy[i]=Math.max(-2,Math.min(2,this.vy[i]+out.y*0.09));
      this.vz[i]=Math.max(-2,Math.min(2,this.vz[i]+out.z*0.09));
    });
  }
  step(dt:number,settings:ParticleSettings,pointer?:ParticlePointer){
    if(!Number.isFinite(dt)||dt<=0)return;
    this.accumulator+=Math.min(dt,0.05);
    const dimension=settings.dimension==="3d"?"3d":"2d";this.targets(settings.shape,dimension);
    const clamp=(v:number,min:number,max:number,fallback:number)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:fallback));
    const spring=clamp(settings.spring,0,20,8),damping=clamp(settings.damping,0,10,4),force=clamp(settings.force,0,3,1.5),radius=clamp(settings.radius,0.05,0.5,0.2);
    const angle=Number.isFinite(settings.rotation)?settings.rotation:0,c=Math.cos(angle),s=Math.sin(angle);
    const drag=Math.exp(-damping*PARTICLE_STEP),h=PARTICLE_STEP;
    const fields=(settings.forcePoints??[]).slice(0,8).map(p=>prepareForce(p,dimension)).filter(p=>p.strength>0);
    const central=clamp(settings.centralGravity??0,0,3,0);
    if(central>0)fields.push(prepareForce({type:"gravity",strength:central,radius:1,falloff:"smooth",azimuth:0,elevation:0,x:0.5,y:0.5,z:0.5},dimension));
    if(pointer?.active&&Number.isFinite(pointer.x)&&Number.isFinite(pointer.y)){
      const cfg=normalizeForce(settings.forceConfig??{type:settings.mode,strength:force,radius});
      fields.push(prepareForce({...cfg,x:pointer.x,y:pointer.y,z:pointer.z??0.5},dimension));
    }
    const out=this.acceleration;
    for(let sub=0;this.accumulator+1e-10>=h&&sub<MAX_SUBSTEPS;sub++){
      this.accumulator=Math.max(0,this.accumulator-h);this.simulationTime+=h;
      for(let i=0;i<this.count;i++){
        const tx=0.5+this.baseX[i]*c+(dimension==="3d"?this.baseZ[i]*s:-this.baseY[i]*s),ty=0.5+(dimension==="3d"?this.baseY[i]:this.baseX[i]*s+this.baseY[i]*c),tz=dimension==="3d"?0.5-this.baseX[i]*s+this.baseZ[i]*c:0.5;
        let ax=(tx-this.x[i])*spring,ay=(ty-this.y[i])*spring,az=(tz-this.z[i])*spring;
        if(fields.length){
          out.x=out.y=out.z=0;
          for(let j=0;j<fields.length;j++)accumulateForce(out,fields[j],this.x[i],this.y[i],this.z[i],this.simulationTime,dimension);
          limitAcceleration(out);ax+=out.x;ay+=out.y;az+=out.z;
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
