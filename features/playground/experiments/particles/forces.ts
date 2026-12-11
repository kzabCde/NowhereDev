import type { Dimension, Point3 } from "./formation";
import type { Values } from "../../core/parameters";
export const FORCE_TYPES=["attract","repel","vortex","turbulence","wind","gravity"] as const;
export const FALLOFFS=["linear","smooth","quadratic","constant"] as const;
export type ForceType=typeof FORCE_TYPES[number];
export type Falloff=typeof FALLOFFS[number];
export type ForceConfig={type:ForceType;strength:number;radius:number;falloff:Falloff;azimuth:number;elevation:number};
export type ForceSource=ForceConfig & Point3;
export type PreparedForce=ForceSource & {radius2:number;dx:number;dy:number;dz:number};
export const MAX_FIELD_ACCELERATION=12;
export const DEFAULT_FORCE:ForceConfig={type:"repel",strength:1.5,radius:0.2,falloff:"linear",azimuth:0,elevation:0};
export const bound=(v:unknown,min:number,max:number,fallback:number)=>typeof v==="number"&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function normalizeForce(raw:Partial<ForceConfig>):ForceConfig{
  return {type:FORCE_TYPES.includes(raw.type as ForceType)?raw.type as ForceType:"repel",strength:bound(raw.strength,0,3,1.5),radius:bound(raw.radius,0.05,1,0.2),falloff:FALLOFFS.includes(raw.falloff as Falloff)?raw.falloff as Falloff:"linear",azimuth:bound(raw.azimuth,0,360,0),elevation:bound(raw.elevation,-90,90,0)};
}
export function forceFromValues(v:Values):ForceConfig{return normalizeForce({type:v.mode as ForceType,strength:Number(v.force),radius:Number(v.radius),falloff:v.forceFalloff as Falloff,azimuth:Number(v.forceAzimuth),elevation:Number(v.forceElevation)});}
export function prepareForce(raw:ForceSource,dimension:Dimension):PreparedForce{
  const f=normalizeForce(raw),a=f.azimuth*Math.PI/180,e=f.elevation*Math.PI/180;
  let dx=Math.cos(a)*Math.cos(e),dy=Math.sin(a)*Math.cos(e),dz=Math.sin(e);
  if(dimension==="2d"){
    if(f.type==="vortex"){dx=0;dy=0;dz=1;}
    else {dx=Math.cos(a);dy=Math.sin(a);dz=0;}
  }
  return {...f,x:bound(raw.x,-3,4,0.5),y:bound(raw.y,-3,4,0.5),z:dimension==="3d"?bound(raw.z,-3,4,0.5):0.5,radius2:f.radius*f.radius,dx,dy,dz};
}
export function falloffWeight(t:number,kind:Falloff){
  if(t>=1)return 0;
  const u=1-Math.max(0,t);
  return kind==="constant"?1:kind==="quadratic"?u*u:kind==="smooth"?u*u*(3-2*u):u;
}
// Writes into a reusable accumulator; no per-particle allocations. Forces use normalized world units.
export function accumulateForce(out:Point3,f:PreparedForce,x:number,y:number,z:number,time:number,dimension:Dimension){
  if(f.strength<=0)return;
  const rx=f.x-x,ry=f.y-y,rz=dimension==="3d"?f.z-z:0,d2=rx*rx+ry*ry+rz*rz;
  if(d2>=f.radius2)return;
  const d=Math.sqrt(d2),w=f.strength*falloffWeight(d/f.radius,f.falloff);
  if(f.type==="wind"){out.x+=w*f.dx;out.y+=w*f.dy;if(dimension==="3d")out.z+=w*f.dz;return;}
  if(f.type==="turbulence"){
    // Smooth deterministic spatial/time-varying vector field; no random calls in hot loop.
    out.x+=w*Math.sin(y*17+z*11+time*2);
    out.y+=w*Math.sin(z*19+x*13-time*1.7);
    if(dimension==="3d")out.z+=w*Math.sin(x*23+y*7+time*1.3);
    return;
  }
  if(d<1e-6)return;
  if(f.type==="vortex"){
    // Axis cross outward radial vector; direction and spin are controlled by azimuth/elevation.
    out.x+=w*(f.dz*ry-f.dy*rz)/d;out.y+=w*(f.dx*rz-f.dz*rx)/d;
    if(dimension==="3d")out.z+=w*(f.dy*rx-f.dx*ry)/d;return;
  }
  const scale=f.type==="gravity"?w/(1+8*d2)/d:(f.type==="repel"?-w:w)/d;
  out.x+=rx*scale;out.y+=ry*scale;if(dimension==="3d")out.z+=rz*scale;
}
export function limitAcceleration(out:Point3){
  const d2=out.x*out.x+out.y*out.y+out.z*out.z;
  if(d2>MAX_FIELD_ACCELERATION*MAX_FIELD_ACCELERATION){const s=MAX_FIELD_ACCELERATION/Math.sqrt(d2);out.x*=s;out.y*=s;out.z*=s;}
}
