import { alpha, blend, type Palette } from "../../core/colors";
import type { Values } from "../../core/parameters";
import type { BodySnapshot, CollisionEvent } from "./physics";
import { outline, SHAPES, type Shape, type Point } from "./shapes";

export type VisualStyle="outline"|"solid"|"neon"|"gradient"|"glass"|"trail";
export type ColorBehavior="alternating"|"birth"|"impact"|"speed"|"generation";
export type VisualSettings={style:VisualStyle;behavior:ColorBehavior;lineWidth:number;opacity:number;glow:number;trailLength:number;grid:boolean;trails:boolean};
const clamp=(value:unknown,min:number,max:number,fallback:number)=>typeof value==="number"&&Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback;
export function visualSettings(v:Values):VisualSettings{
  const style=v.visualStyle,behavior=v.colorBehavior;
  return {style:style==="solid"||style==="neon"||style==="gradient"||style==="glass"||style==="trail"?style:"outline",
    behavior:behavior==="birth"||behavior==="impact"||behavior==="speed"||behavior==="generation"?behavior:"alternating",
    lineWidth:clamp(v.strokeWidth,0.5,4,1.4),opacity:clamp(v.bodyOpacity,0.1,1,1),glow:clamp(v.glowStrength,0,16,8),
    trailLength:Math.floor(clamp(v.trailLength,4,24,12)),grid:v.showGrid!==false,trails:v.showTrails===true||style==="trail"};
}
export function stableTint(id:number){return (Math.imul(id|0,2654435761)>>>0)/4294967296;}
export function bodyColor(b:BodySnapshot,index:number,colors:Palette,behavior:ColorBehavior,impacts=0):string{
  if(behavior==="birth")return blend(colors.primary,colors.secondary,stableTint(b.id));
  if(behavior==="impact")return impacts%2?colors.secondary:colors.primary;
  if(behavior==="speed")return blend(colors.primary,colors.secondary,Math.min(1,Math.hypot(b.vx,b.vy)/3));
  if(behavior==="generation")return blend(colors.primary,colors.secondary,Math.min(1,b.generation/12));
  return colors.custom&&index%2?colors.secondary:colors.primary;
}
export const MAX_TRAIL_POINTS=24;
export class VisualHistory{
  private readonly trails=new Map<number,Point[]>();
  private readonly hits=new Map<number,number>();
  update(bodies:readonly BodySnapshot[],events:readonly CollisionEvent[],length:number,advance:boolean,enabled:boolean){
    const ids=new Set(bodies.map(b=>b.id)),n=Math.floor(clamp(length,4,MAX_TRAIL_POINTS,12));
    for(const id of this.hits.keys())if(!ids.has(id))this.hits.delete(id);
    for(const id of this.trails.keys())if(!ids.has(id)||!enabled)this.trails.delete(id);
    for(const event of events){
      if(event.phase!=="start")continue;
      for(const id of [event.a,event.b])if(ids.has(id))this.hits.set(id,((this.hits.get(id)??0)+1)%2);
    }
    if(!enabled)return;
    for(const b of bodies){
      let trail=this.trails.get(b.id);
      if(!trail){trail=[];this.trails.set(b.id,trail);}
      const last=trail[trail.length-1],p={x:b.x,y:b.y};
      if(last&&Math.hypot(p.x-last.x,p.y-last.y)>0.4)trail.length=0;
      if(advance||!trail.length){
        const previous=trail[trail.length-1];
        if(!previous||Math.hypot(p.x-previous.x,p.y-previous.y)>0.001)trail.push(p);
      }
      if(trail.length>n)trail.splice(0,trail.length-n);
    }
  }
  path(id:number):readonly Point[]{return this.trails.get(id)??[];}
  impact(id:number){return this.hits.get(id)??0;}
  clearTrails(){this.trails.clear();}
  clear(){this.trails.clear();this.hits.clear();}
}
const unitOutlines=new Map<Shape,Point[]>(SHAPES.map(shape=>[shape,outline(shape,1)]));
export function renderBudget(v:VisualSettings,count:number,quality:unknown,width:number){
  const reduced=quality==="low"||quality!=="high"&&(count>=100||width<480&&count>=50);
  const dense=count>=150;
  return {visual:reduced?{...v,glow:Math.min(v.glow,dense?0:3)}:v,trailStride:reduced?(dense?4:2):1};
}
export function traceBody(ctx:CanvasRenderingContext2D,b:BodySnapshot,x:number,y:number,r:number){
  ctx.beginPath();
  if(b.shape==="circle")ctx.arc(x,y,r,0,Math.PI*2);
  else{
    const co=Math.cos(b.angle),si=Math.sin(b.angle);
    (unitOutlines.get(b.shape)??[]).forEach((p,i)=>{const px=x+(p.x*co-p.y*si)*r,py=y+(p.x*si+p.y*co)*r;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});ctx.closePath();
  }
}
export function paintBody(ctx:CanvasRenderingContext2D,b:BodySnapshot,x:number,y:number,r:number,ink:string,colors:Palette,v:VisualSettings){
  ctx.save();ctx.globalAlpha=v.opacity;ctx.lineWidth=v.lineWidth;ctx.strokeStyle=ink;ctx.fillStyle=ink;
  traceBody(ctx,b,x,y,r);
  if(v.style==="solid"){ctx.fill();}
  else if(v.style==="neon"){ctx.shadowColor=ink;ctx.shadowBlur=v.glow;ctx.fillStyle=alpha(ink,0.12);ctx.fill();ctx.stroke();}
  else if(v.style==="gradient"||v.style==="glass"){
    if(v.style==="gradient"){
      const g=ctx.createLinearGradient(x-r,y-r,x+r,y+r);g.addColorStop(0,ink);g.addColorStop(1,colors.secondary);ctx.fillStyle=g;
    }else{
      const g=ctx.createRadialGradient(x-r*0.35,y-r*0.35,0,x,y,Math.max(0.001,r));
      g.addColorStop(0,alpha(ink,0.7));g.addColorStop(0.45,alpha(ink,0.15));g.addColorStop(1,alpha(colors.secondary,0.4));ctx.fillStyle=g;
    }
    ctx.fill();ctx.stroke();
  }else ctx.stroke();
  if(b.frozen){ctx.shadowBlur=0;ctx.fillStyle=alpha(ink,0.45);ctx.fill();}
  ctx.restore();
}
