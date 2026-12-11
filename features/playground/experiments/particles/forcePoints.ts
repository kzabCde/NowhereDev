import { bound, normalizeForce, type ForceSource, type ForceConfig } from "./forces";
export const MAX_FORCE_POINTS=8;
export const MAX_FORCE_POINT_TEXT=4096;
export type ForcePoint=ForceSource & {id:number;enabled:boolean};
function point(raw:unknown):ForcePoint|null{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const v=raw as Partial<ForcePoint>;
  if(!Number.isInteger(v.id)||v.id!<1||v.id!>MAX_FORCE_POINTS)return null;
  return {...normalizeForce(v),id:v.id!,enabled:v.enabled!==false,x:bound(v.x,0,1,0.5),y:bound(v.y,0,1,0.5),z:bound(v.z,0,1,0.5)};
}
export function normalizePoints(raw:unknown):ForcePoint[]{
  if(!Array.isArray(raw))return [];
  const result:ForcePoint[]=[],ids=new Set<number>();
  for(const entry of raw.slice(0,MAX_FORCE_POINTS)){
    const p=point(entry);if(!p||ids.has(p.id))continue;
    ids.add(p.id);result.push(p);
  }
  return result;
}
export function parseForcePoints(raw:unknown):ForcePoint[]{
  if(typeof raw!=="string"||raw.length>MAX_FORCE_POINT_TEXT)return [];
  try{return normalizePoints(JSON.parse(raw));}catch{return [];}
}
export function serializeForcePoints(raw:readonly ForcePoint[]):string{return JSON.stringify(normalizePoints(raw));}
export function addForcePoint(points:readonly ForcePoint[],config:ForceConfig,position={x:0.5,y:0.5,z:0.5}):ForcePoint[]{
  const current=normalizePoints(points);
  if(current.length>=MAX_FORCE_POINTS)return current;
  const used=new Set(current.map(p=>p.id));let id=1;while(used.has(id))id++;
  return normalizePoints([...current,{...config,...position,id,enabled:true}]);
}
export function updateForcePoint(points:readonly ForcePoint[],id:number,patch:Partial<ForcePoint>):ForcePoint[]{
  return normalizePoints(points.map(p=>p.id===id?{...p,...patch,id:p.id}:p));
}
