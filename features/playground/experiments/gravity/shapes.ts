import { Bodies, Body, type IBodyDefinition } from "matter-js";
import type { Values } from "../../core/parameters";

export const SHAPES=["circle","square","triangle","rectangle","pentagon","hexagon","star","capsule","diamond"] as const;
export type Shape=typeof SHAPES[number];
export type Point={x:number;y:number};
export type ShapeSettings={shape:Shape|"random";randomSize:boolean;density:number;spin:number;rotation:boolean;inheritance:"parent"|"selected"|"random"};
export const DEFAULT_SHAPE:ShapeSettings={shape:"circle",randomSize:false,density:1,spin:0,rotation:true,inheritance:"parent"};
const clamp=(v:unknown,min:number,max:number,fallback:number)=>typeof v==="number"&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function shapeSettings(raw:Partial<ShapeSettings>):ShapeSettings{
  return {shape:raw.shape==="random"||SHAPES.includes(raw.shape as Shape)?raw.shape as Shape|"random":"circle",
    randomSize:raw.randomSize===true,density:clamp(raw.density,0.25,4,1),spin:clamp(raw.spin,-12,12,0),
    rotation:raw.rotation!==false,inheritance:raw.inheritance==="selected"||raw.inheritance==="random"?raw.inheritance:"parent"};
}
export function shapeFromValues(v:Values):ShapeSettings{
  return shapeSettings({shape:v.shape as ShapeSettings["shape"],randomSize:v.randomSize===true,density:Number(v.density),spin:Number(v.spin),rotation:v.rotation!==false,inheritance:v.shapeInheritance as ShapeSettings["inheritance"]});
}
export function chooseShape(shape:Shape|"random",random:()=>number):Shape{
  return shape==="random"?SHAPES[Math.min(SHAPES.length-1,Math.max(0,Math.floor(random()*SHAPES.length)))]:shape;
}
// All local outlines fit within the requested circumradius. Positive y is down.
export function outline(shape:Shape,r:number):Point[]{
  const regular=(n:number,angle=-Math.PI/2)=>Array.from({length:n},(_,i)=>({x:r*Math.cos(angle+i*Math.PI*2/n),y:r*Math.sin(angle+i*Math.PI*2/n)}));
  if(shape==="rectangle"){const x=r*0.8944271909999159,y=r*0.4472135954999579;return [{x:-x,y:-y},{x,y:-y},{x,y},{x:-x,y}];}
  if(shape==="capsule"){
    const p:Point[]=[];for(let i=0;i<=8;i++){const a=-Math.PI/2+i*Math.PI/8;p.push({x:r*0.5+r*0.5*Math.cos(a),y:r*0.5*Math.sin(a)});}
    for(let i=0;i<=8;i++){const a=Math.PI/2+i*Math.PI/8;p.push({x:-r*0.5+r*0.5*Math.cos(a),y:r*0.5*Math.sin(a)});}return p;
  }
  if(shape==="star")return regular(10).map((p,i)=>i%2?{x:p.x*0.45,y:p.y*0.45}:p);
  return regular(shape==="circle"?24:shape==="triangle"?3:shape==="pentagon"?5:shape==="hexagon"?6:4,shape==="square"?-Math.PI/4:-Math.PI/2);
}
export function createShape(shape:Shape,x:number,y:number,r:number,options:IBodyDefinition):Body{
  if(shape==="circle")return Bodies.circle(x,y,r,options);
  const vertices=outline(shape,r);
  if(shape!=="star")return Bodies.fromVertices(x,y,[vertices],options);
  // Ten convex triangles form the concave outline. Explicit compound avoids decomp dependency.
  const parts=vertices.map((a,i)=>{
    const b=vertices[(i+1)%vertices.length];
    return Bodies.fromVertices(x+(a.x+b.x)/3,y+(a.y+b.y)/3,[[{x:0,y:0},a,b]],options,false,0.001,0,0.001);
  });
  const body=Body.create({...options,parts});
  Body.setPosition(body,{x,y});return body;
}
