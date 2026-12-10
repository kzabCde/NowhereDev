import type { Values } from "../../core/parameters";
import type { Point } from "./shapes";
export type Boundary="square"|"circle"|"triangle"|"hexagon"|"wrap";
export type Obstacles="none"|"ramps"|"pegs"|"divider";
export type WorldSettings={boundary:Boundary;orientation:number;direction:number;wind:number;obstacles:Obstacles};
export const DEFAULT_WORLD:WorldSettings={boundary:"square",orientation:0,direction:0,wind:0,obstacles:"none"};
const bounded=(v:unknown,min:number,max:number,fallback:number)=>typeof v==="number"&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function worldSettings(raw:Partial<WorldSettings>):WorldSettings{
  return {boundary:raw.boundary==="circle"||raw.boundary==="triangle"||raw.boundary==="hexagon"||raw.boundary==="wrap"?raw.boundary:"square",
    orientation:bounded(raw.orientation,0,360,0)%360,direction:bounded(raw.direction,0,360,0)%360,wind:bounded(raw.wind,-2,2,0),
    obstacles:raw.obstacles==="ramps"||raw.obstacles==="pegs"||raw.obstacles==="divider"?raw.obstacles:"none"};
}
export function worldFromValues(v:Values):WorldSettings{return worldSettings({boundary:v.boundary as Boundary,orientation:Number(v.worldOrientation),direction:Number(v.gravityDirection),wind:Number(v.wind),obstacles:v.obstacles as Obstacles});}
export function gravityVector(gravity:number,world:WorldSettings):Point{
  const a=world.direction*Math.PI/180;
  return {x:gravity*Math.sin(a)+world.wind,y:gravity*Math.cos(a)};
}
// Clockwise (screen coordinates), convex inner wall outline in normalized room coordinates.
export function boundaryPoints(world:WorldSettings):Point[]{
  if(world.boundary==="wrap")return [];
  const a=world.orientation*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  if(world.boundary==="square"){
    const r=0.5/(Math.abs(c)+Math.abs(s));
    return [{x:-r,y:-r},{x:r,y:-r},{x:r,y:r},{x:-r,y:r}].map(p=>({x:0.5+p.x*c-p.y*s,y:0.5+p.x*s+p.y*c}));
  }
  const n=world.boundary==="circle"?40:world.boundary==="triangle"?3:6,r=world.boundary==="circle"?0.49:0.48;
  return Array.from({length:n},(_,i)=>{const t=a-Math.PI/2+i*Math.PI*2/n;return {x:0.5+r*Math.cos(t),y:0.5+r*Math.sin(t)};});
}
const planeCache=new WeakMap<readonly Point[],{a:Point;nx:number;ny:number}[]>();
function halfPlanes(points:readonly Point[]){
  const cached=planeCache.get(points);if(cached)return cached;
  const planes=points.map((a,i)=>{const b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);return {a,nx:-dy/l,ny:dx/l};});
  planeCache.set(points,planes);return planes;
}
export function insideBoundary(p:Point,r:number,points:readonly Point[]){
  if(!points.length)return p.x>=r-1e-8&&p.x<=1-r+1e-8&&p.y>=r-1e-8&&p.y<=1-r+1e-8;
  return halfPlanes(points).every(({a,nx,ny})=>(p.x-a.x)*nx+(p.y-a.y)*ny>=r-1e-8);
}
export function projectInside(p:Point,r:number,points:readonly Point[]):Point{
  const q={x:Number.isFinite(p.x)?p.x:0.5,y:Number.isFinite(p.y)?p.y:0.5};
  if(!points.length)return {x:Math.max(r,Math.min(1-r,q.x)),y:Math.max(r,Math.min(1-r,q.y))};
  const planes=halfPlanes(points);
  for(let pass=0;pass<12;pass++)for(const {a,nx,ny} of planes){
    const d=(q.x-a.x)*nx+(q.y-a.y)*ny;
    if(d<r){q.x+=(r-d)*nx;q.y+=(r-d)*ny;}
  }
  return insideBoundary(q,r,points)?q:{x:0.5,y:0.5};
}
export function wrapPoint(p:Point):Point{
  const wrap=(v:number)=>((v%1)+1)%1;
  return {x:wrap(p.x),y:wrap(p.y)};
}
export type ObstacleSpec={x:number;y:number;width:number;height:number;angle:number;circle?:boolean};
export function obstacleSpecs(layout:Obstacles):ObstacleSpec[]{
  if(layout==="ramps")return [{x:0.38,y:0.4,width:0.24,height:0.025,angle:0.35},{x:0.62,y:0.63,width:0.24,height:0.025,angle:-0.35}];
  if(layout==="pegs")return [{x:0.4,y:0.4,width:0.055,height:0.055,angle:0,circle:true},{x:0.6,y:0.4,width:0.055,height:0.055,angle:0,circle:true},{x:0.5,y:0.6,width:0.055,height:0.055,angle:0,circle:true}];
  if(layout==="divider")return [{x:0.5,y:0.5,width:0.028,height:0.32,angle:0}];
  return [];
}
