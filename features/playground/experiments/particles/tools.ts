import type { Dimension,Point3 } from "./formation";
import type { Camera } from "./camera";
import type { ForceConfig } from "./forces";
import { bound } from "./forces";
import { addForcePoint,updateForcePoint,type ForcePoint } from "./forcePoints";
import { projectPoint,screenToWorld } from "./projection";
export const TOOLS=["force","explosion","brush","erase","freeze","distort","force-point","rebuild"] as const;
export type ParticleTool=typeof TOOLS[number];
export function selectedTool(raw:unknown):ParticleTool{return TOOLS.includes(raw as ParticleTool)?raw as ParticleTool:"force";}
export const MAX_BRUSH_BATCH=128,MAX_ERASE_BATCH=256;
export function worldPoint(x:number,y:number,dimension:Dimension,width:number,height:number,camera:Camera,depth=0):Point3{
  return screenToWorld(x,y,dimension,width,height,camera,bound(depth,-0.5,0.5,0));
}
export type PointGesture={startX:number;startY:number;id:number|null;depth:number;offsetX:number;offsetY:number};
export function beginPointGesture(points:readonly ForcePoint[],x:number,y:number,dimension:Dimension,width:number,height:number,camera:Camera,depth:number):PointGesture{
  let hit:ForcePoint|undefined,best=18,hitDepth=-Infinity,px=x,py=y;
  for(const point of points){
    const q=projectPoint(point,dimension,width,height,camera);
    const distance=Math.hypot((q.x-x)*width,(q.y-y)*height);
    if(distance<best-1e-6||distance<=best+1e-6&&q.depth>hitDepth){hit=point;best=distance;hitDepth=q.depth;px=q.x;py=q.y;}
  }
  return {startX:x,startY:y,id:hit?.id??null,depth:hit?hitDepth:bound(depth,-0.5,0.5,0),offsetX:px-x,offsetY:py-y};
}
export function finishPointGesture(points:readonly ForcePoint[],gesture:PointGesture,x:number,y:number,dimension:Dimension,width:number,height:number,camera:Camera,config:ForceConfig):ForcePoint[]{
  // Keep the selected point on its camera-space depth plane; preserve Z in 2D.
  const p=screenToWorld(x+gesture.offsetX,y+gesture.offsetY,dimension,width,height,camera,gesture.depth);
  if(gesture.id!==null){
    const old=points.find(f=>f.id===gesture.id);if(!old)return [...points];
    if(Math.hypot((x-gesture.startX)*width,(y-gesture.startY)*height)<2)return [...points];
    return updateForcePoint(points,old.id,{x:p.x,y:p.y,z:dimension==="3d"?p.z:old.z});
  }
  // A drag on empty space is not a second source; one new point on release.
  return addForcePoint(points,config,p);
}
