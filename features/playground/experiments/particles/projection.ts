import { MAX_PARTICLES } from "./pool";
import type { Dimension, Point3 } from "./formation";
import type { ParticleField } from "./model";

// Fixed view for P03. P04 will expose camera state and navigation.
const YAW=0.42,TILT=-0.28,C=Math.cos(YAW),S=Math.sin(YAW),CT=Math.cos(TILT),ST=Math.sin(TILT),DISTANCE=1.8;
export type Projection={x:number;y:number;scale:number;depth:number};
export function projectPoint(p:Point3,dimension:Dimension,width:number,height:number):Projection{
  if(dimension==="2d")return {x:p.x,y:p.y,scale:1,depth:0};
  const x=p.x-0.5,y=p.y-0.5,z=p.z-0.5,rx=x*C-z*S,rz=x*S+z*C,ry=y*CT-rz*ST,depth=y*ST+rz*CT;
  const scale=DISTANCE/Math.max(0.8,DISTANCE-depth),side=Math.min(width,height);
  return {x:0.5+rx*scale*side/Math.max(1,width),y:0.5+ry*scale*side/Math.max(1,height),scale,depth};
}
// Screen point on the fixed camera's center plane, inverse of projectPoint at depth zero.
export function screenToWorld(x:number,y:number,dimension:Dimension,width:number,height:number):Point3{
  if(dimension==="2d")return {x,y,z:0.5};
  const side=Math.max(1,Math.min(width,height)),rx=(x-0.5)*width/side,ry=(y-0.5)*height/side;
  const wy=ry*CT,rz=-ry*ST;
  return {x:0.5+rx*C+rz*S,y:0.5+wy,z:0.5-rx*S+rz*C};
}
export class ProjectedParticles {
  readonly x=new Float32Array(MAX_PARTICLES);readonly y=new Float32Array(MAX_PARTICLES);readonly scale=new Float32Array(MAX_PARTICLES);
  count=0;
  update(field:ParticleField,dimension:Dimension,width:number,height:number){
    this.count=field.count;
    if(dimension==="2d"){
      this.x.set(field.x);this.y.set(field.y);this.scale.fill(1,0,this.count);return;
    }
    const side=Math.min(width,height),sx=side/Math.max(1,width),sy=side/Math.max(1,height);
    for(let i=0;i<this.count;i++){
      const x=field.x[i]-0.5,y=field.y[i]-0.5,z=field.z[i]-0.5,rx=x*C-z*S,rz=x*S+z*C,ry=y*CT-rz*ST,depth=y*ST+rz*CT;
      const scale=DISTANCE/Math.max(0.8,DISTANCE-depth);
      this.x[i]=0.5+rx*scale*sx;this.y[i]=0.5+ry*scale*sy;this.scale[i]=scale;
    }
  }
}
