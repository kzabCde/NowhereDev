import { MAX_PARTICLES } from "./pool";
import type { Dimension, Point3 } from "./formation";
import type { ParticleField } from "./model";
import { DEFAULT_CAMERA, type Camera } from "./camera";

const DISTANCE=1.8;
export type Projection={x:number;y:number;scale:number;depth:number;opacity:number};
function basis(camera:Camera,width:number,height:number){
  const yaw=camera.yaw*Math.PI/180,pitch=camera.pitch*Math.PI/180,side=Math.max(1,Math.min(width,height));
  return {c:Math.cos(yaw),s:Math.sin(yaw),ct:Math.cos(pitch),st:Math.sin(pitch),sx:side/Math.max(1,width),sy:side/Math.max(1,height)};
}
export function projectPoint(p:Point3,dimension:Dimension,width:number,height:number,camera:Camera=DEFAULT_CAMERA):Projection{
  if(dimension==="2d")return {x:p.x,y:p.y,scale:1,depth:0,opacity:1};
  const {c,s,ct,st,sx,sy}=basis(camera,width,height);
  const x=p.x-0.5,y=p.y-0.5,z=p.z-0.5,rx=x*c-z*s,rz=x*s+z*c,ry=y*ct-rz*st,depth=y*st+rz*ct;
  const perspective=camera.projection==="perspective"?DISTANCE/Math.max(0.8,DISTANCE-depth):1;
  return {x:0.5+(rx*perspective*camera.zoom+camera.panX)*sx,y:0.5+(ry*perspective*camera.zoom+camera.panY)*sy,
    scale:camera.zoom*(camera.attenuation?perspective:1),depth,opacity:camera.attenuation?Math.max(0.4,Math.min(1,0.78+depth*0.35)):1};
}
// Ray-plane intersection at a selected camera-space depth; zero preserves legacy behavior.
export function screenToWorld(x:number,y:number,dimension:Dimension,width:number,height:number,camera:Camera=DEFAULT_CAMERA,depth=0):Point3{
  if(dimension==="2d")return {x,y,z:0.5};
  const {c,s,ct,st,sx,sy}=basis(camera,width,height);
  const d=Number.isFinite(depth)?Math.max(-1,Math.min(1,depth)):0;
  const perspective=camera.projection==="perspective"?DISTANCE/Math.max(0.8,DISTANCE-d):1;
  const rx=((x-0.5)/sx-camera.panX)/(camera.zoom*perspective),ry=((y-0.5)/sy-camera.panY)/(camera.zoom*perspective);
  const wy=ry*ct+d*st,rz=-ry*st+d*ct;
  return {x:0.5+rx*c+rz*s,y:0.5+wy,z:0.5-rx*s+rz*c};
}
export class ProjectedParticles {
  readonly x=new Float32Array(MAX_PARTICLES);readonly y=new Float32Array(MAX_PARTICLES);readonly scale=new Float32Array(MAX_PARTICLES);readonly opacity=new Float32Array(MAX_PARTICLES);
  count=0;
  update(field:ParticleField,dimension:Dimension,width:number,height:number,camera:Camera=DEFAULT_CAMERA){
    this.count=field.count;
    if(dimension==="2d"){this.x.set(field.x);this.y.set(field.y);this.scale.fill(1,0,this.count);this.opacity.fill(1,0,this.count);return;}
    const {c,s,ct,st,sx,sy}=basis(camera,width,height);
    for(let i=0;i<this.count;i++){
      const x=field.x[i]-0.5,y=field.y[i]-0.5,z=field.z[i]-0.5,rx=x*c-z*s,rz=x*s+z*c,ry=y*ct-rz*st,depth=y*st+rz*ct;
      const perspective=camera.projection==="perspective"?DISTANCE/Math.max(0.8,DISTANCE-depth):1;
      this.x[i]=0.5+(rx*perspective*camera.zoom+camera.panX)*sx;this.y[i]=0.5+(ry*perspective*camera.zoom+camera.panY)*sy;
      this.scale[i]=camera.zoom*(camera.attenuation?perspective:1);
      this.opacity[i]=camera.attenuation?Math.max(0.4,Math.min(1,0.78+depth*0.35)):1;
    }
  }
}
