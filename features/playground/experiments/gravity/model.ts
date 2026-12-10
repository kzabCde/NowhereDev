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
export type Body={x:number;y:number;vx:number;vy:number;r:number;invMass:number};
export type GravitySettings={gravity:number;restitution:number;friction:number;drag:number};
export const FIXED_STEP=1/120;
export const MAX_BODIES=100;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export function makeBody(x:number,y:number,r:number,vx=0,vy=0):Body{
  r=clamp(r,0.015,0.06);
  return {x:clamp(x,r,1-r),y:clamp(y,r,1-r),vx:clamp(vx,-4,4),vy:clamp(vy,-4,4),r,invMass:1/(r*r)};
}
export function collide(a:Body,b:Body,restitution:number,friction:number):boolean{
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),radius=a.r+b.r;
  if(d>=radius)return false;
  const nx=d>1e-8?dx/d:1,ny=d>1e-8?dy/d:0;
  const total=a.invMass+b.invMass;
  const correction=Math.max(0,radius-d-0.0001)*0.8/total;
  a.x-=nx*correction*a.invMass;a.y-=ny*correction*a.invMass;
  b.x+=nx*correction*b.invMass;b.y+=ny*correction*b.invMass;
  const rx=b.vx-a.vx,ry=b.vy-a.vy,normal=rx*nx+ry*ny;
  if(normal>=0)return true;
  const impulse=-(1+restitution)*normal/total;
  a.vx-=impulse*nx*a.invMass;a.vy-=impulse*ny*a.invMass;
  b.vx+=impulse*nx*b.invMass;b.vy+=impulse*ny*b.invMass;
  const tx=-ny,ty=nx,tangent=rx*tx+ry*ty;
  const f=clamp(-tangent/total,-impulse*friction,impulse*friction);
  a.vx-=f*tx*a.invMass;a.vy-=f*ty*a.invMass;
  b.vx+=f*tx*b.invMass;b.vy+=f*ty*b.invMass;
  return true;
}
export function walls(b:Body,settings:GravitySettings){
  const bounce=(v:number)=>Math.abs(v)<0.035?0:-v*settings.restitution;
  const grip=1-settings.friction*0.25;
  if(b.x<b.r){b.x=b.r;if(b.vx<0){b.vx=bounce(b.vx);b.vy*=grip;}}
  if(b.x>1-b.r){b.x=1-b.r;if(b.vx>0){b.vx=bounce(b.vx);b.vy*=grip;}}
  if(b.y<b.r){b.y=b.r;if(b.vy<0){b.vy=bounce(b.vy);b.vx*=grip;}}
  if(b.y>1-b.r){b.y=1-b.r;if(b.vy>0){b.vy=bounce(b.vy);b.vx*=grip;}}
}
export class GravityWorld{
  readonly bodies:Body[]=[];
  private accumulator=0;
  seed(){
    this.bodies.length=0;this.accumulator=0;
    for(let i=0;i<8;i++)this.bodies.push(makeBody(0.22+(i%4)*0.18,0.2+Math.floor(i/4)*0.16,0.026+(i%3)*0.006,(i%2?1:-1)*0.12,0));
  }
  trim(limit:number){const n=clamp(Math.floor(limit),1,MAX_BODIES);if(this.bodies.length>n)this.bodies.splice(0,this.bodies.length-n);}
  spawn(x:number,y:number,r:number,vx:number,vy:number,limit:number){
    const n=clamp(Math.floor(limit),1,MAX_BODIES);
    // Evict oldest body rather than growing without bounds.
    if(this.bodies.length>=n)this.bodies.splice(0,this.bodies.length-n+1);
    this.bodies.push(makeBody(x,y,r,vx,vy));
  }
  advance(delta:number,settings:GravitySettings){
    if(!Number.isFinite(delta)||delta<=0)return;
    this.accumulator+=Math.min(delta,0.05);
    let steps=0;
    while(this.accumulator+1e-10>=FIXED_STEP&&steps<6){
      this.step(settings);this.accumulator=Math.max(0,this.accumulator-FIXED_STEP);steps++;
    }
  }
  private step(settings:GravitySettings){
    const damping=Math.exp(-settings.drag*FIXED_STEP);
    for(const b of this.bodies){
      b.vx=clamp(b.vx*damping,-4,4);b.vy=clamp((b.vy+settings.gravity*FIXED_STEP)*damping,-4,4);
      b.x+=b.vx*FIXED_STEP;b.y+=b.vy*FIXED_STEP;walls(b,settings);
    }
    for(let pass=0;pass<3;pass++){
      for(let i=0;i<this.bodies.length;i++)for(let j=i+1;j<this.bodies.length;j++)collide(this.bodies[i],this.bodies[j],settings.restitution,settings.friction);
      for(const b of this.bodies){b.vx=clamp(b.vx,-4,4);b.vy=clamp(b.vy,-4,4);walls(b,settings);}
    }
  }
}
export function roomCoordinates(x:number,y:number,width:number,height:number):[number,number]{
  const side=Math.max(1,Math.min(width,height)*0.9);
  return [clamp((x*width-(width-side)/2)/side,0,1),clamp((y*height-(height-side)/2)/side,0,1)];
}
