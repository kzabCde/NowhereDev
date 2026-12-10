import type { PointerSample, RendererFactory } from "../../core/runtime";
import { GravityWorld, roomCoordinates, type GravitySettings } from "./model";
export const gravityRenderer:RendererFactory=canvas=>{
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas 2D unavailable");
  const world=new GravityWorld();world.seed();
  let start:PointerSample|undefined,latest:PointerSample|undefined;
  const pending:{start:PointerSample;end:PointerSample}[]=[];
  return {
    pointer(sample){
      if(sample.active){if(!start)start=sample;latest=sample;}
      else if(sample.cancelled){start=undefined;latest=undefined;}
      else if(start){if(pending.length>=16)pending.shift();pending.push({start,end:latest??start});start=undefined;latest=undefined;}
    },
    draw({width,height,pixelRatio,delta,values}){
      const settings:GravitySettings={gravity:Number(values.gravity),restitution:Number(values.restitution),friction:Number(values.friction),drag:Number(values.drag)};
      const limit=Number(values.limit);world.trim(limit);
      for(const event of pending){
        const [x,y]=roomCoordinates(event.start.x,event.start.y,width,height);
        const [ex,ey]=roomCoordinates(event.end.x,event.end.y,width,height);
        world.spawn(x,y,Number(values.radius),(ex-x)*6,(ey-y)*6,limit);
      }
      pending.length=0;
      if(delta>0)world.advance(delta,settings);
      const side=Math.max(1,Math.min(width,height)*0.9),ox=(width-side)/2,oy=(height-side)/2;
      const ink=values.palette==="cyan"?"#9be8ef":values.palette==="amber"?"#f4c47c":"#e8e8e5";
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);ctx.fillStyle="#101315";ctx.fillRect(0,0,width,height);
      ctx.strokeStyle="#555b5e";ctx.lineWidth=1;ctx.strokeRect(ox,oy,side,side);
      ctx.beginPath();ctx.strokeStyle="#292e31";
      for(let i=1;i<10;i++){const p=i*side/10;ctx.moveTo(ox+p,oy);ctx.lineTo(ox+p,oy+side);ctx.moveTo(ox,oy+p);ctx.lineTo(ox+side,oy+p);}
      ctx.stroke();
      ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineWidth=1.4;
      for(const b of world.bodies){
        const x=ox+b.x*side,y=oy+b.y*side,r=b.r*side;
        ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();
        if(values.vectors){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+b.vx*side*0.08,y+b.vy*side*0.08);ctx.stroke();}
      }
      if(start&&latest){
        const [x,y]=roomCoordinates(start.x,start.y,width,height),[ex,ey]=roomCoordinates(latest.x,latest.y,width,height);
        ctx.beginPath();ctx.moveTo(ox+x*side,oy+y*side);ctx.lineTo(ox+ex*side,oy+ey*side);ctx.stroke();
      }
      ctx.font="11px monospace";ctx.fillText(world.bodies.length+"/"+limit+" BODIES",8,12,Math.max(1,width-16));
    },
    dispose(){pending.length=0;world.bodies.length=0;start=undefined;latest=undefined;},
  };
};
