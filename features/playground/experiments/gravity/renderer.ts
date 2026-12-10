import { paletteFor, blend } from "../../core/colors";
import type { PointerSample, RendererFactory } from "../../core/runtime";
import { multiplicationFromValues, roomCoordinates, type GravitySettings } from "./model";
import { GravityWorld } from "./physics";
import { outline, shapeFromValues } from "./shapes";
import { worldFromValues } from "./world";
export const gravityRenderer:RendererFactory=canvas=>{
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas 2D unavailable");
  const world=new GravityWorld();let seeded=false;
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
      const limit=Number(values.limit);world.configure(settings);world.configureWorld(worldFromValues(values));world.configureShape(shapeFromValues(values));world.configureMultiplication(multiplicationFromValues(values));world.trim(limit);
      if(!seeded){world.seed();seeded=true;world.trim(limit);}
      for(const event of pending){
        const [x,y]=roomCoordinates(event.start.x,event.start.y,width,height);
        const [ex,ey]=roomCoordinates(event.end.x,event.end.y,width,height);
        world.spawn(x,y,Number(values.radius),(ex-x)*6,(ey-y)*6,limit);
      }
      pending.length=0;
      if(delta>0)world.advance(delta,settings);
      // External events are separate from the per-step multiplication queue.
      world.drainCollisions();
      const side=Math.max(1,Math.min(width,height)*0.9),ox=(width-side)/2,oy=(height-side)/2;
      const colors=paletteFor("gravity",values),ink=colors.primary;
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);ctx.fillStyle=colors.background;ctx.fillRect(0,0,width,height);
      ctx.strokeStyle=colors.custom?blend(colors.background,colors.secondary,0.5):"#555b5e";ctx.lineWidth=1;
      const path=(points:readonly {x:number;y:number}[])=>{ctx.beginPath();points.forEach((p,i)=>{if(i===0)ctx.moveTo(ox+p.x*side,oy+p.y*side);else ctx.lineTo(ox+p.x*side,oy+p.y*side);});ctx.closePath();};
      const boundary=world.boundaryOutline;
      if(values.boundary==="square"&&Number(values.worldOrientation)===0||values.boundary===undefined)ctx.strokeRect(ox,oy,side,side);
      else if(boundary.length){path(boundary);ctx.stroke();}
      else{ctx.setLineDash([5,5]);ctx.strokeRect(ox,oy,side,side);ctx.setLineDash([]);}
      ctx.save();if(boundary.length){path(boundary);ctx.clip();}
      ctx.beginPath();ctx.strokeStyle=colors.custom?blend(colors.background,colors.secondary,0.16):"#292e31";
      for(let i=1;i<10;i++){const p=i*side/10;ctx.moveTo(ox+p,oy);ctx.lineTo(ox+p,oy+side);ctx.moveTo(ox,oy+p);ctx.lineTo(ox+side,oy+p);}
      ctx.stroke();ctx.restore();
      ctx.strokeStyle=colors.secondary;ctx.fillStyle=blend(colors.background,colors.secondary,0.25);
      for(const obstacle of world.obstacleOutlines){path(obstacle);ctx.fill();ctx.stroke();}
      ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineWidth=1.4;
      for(const [index,b] of world.bodies.entries()){
        ctx.strokeStyle=colors.custom&&index%2?colors.secondary:ink;
        const x=ox+b.x*side,y=oy+b.y*side,r=b.r*side;
        ctx.beginPath();
        if(b.shape==="circle")ctx.arc(x,y,r,0,Math.PI*2);
        else{
          const co=Math.cos(b.angle),si=Math.sin(b.angle);
          outline(b.shape,r).forEach((p,i)=>{const px=x+p.x*co-p.y*si,py=y+p.x*si+p.y*co;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});ctx.closePath();
        }
        ctx.stroke();
        if(values.vectors){ctx.strokeStyle=colors.secondary;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+b.vx*side*0.08,y+b.vy*side*0.08);ctx.stroke();}
      }
      if(start&&latest){
        ctx.strokeStyle=colors.secondary;
        const [x,y]=roomCoordinates(start.x,start.y,width,height),[ex,ey]=roomCoordinates(latest.x,latest.y,width,height);
        ctx.beginPath();ctx.moveTo(ox+x*side,oy+y*side);ctx.lineTo(ox+ex*side,oy+ey*side);ctx.stroke();
      }
      ctx.font="11px monospace";ctx.fillText(world.count+"/"+limit+" BODIES",8,12,Math.max(1,width-16));
      if(values.multiply){const generation=world.bodies.reduce((max,b)=>Math.max(max,b.generation),0);ctx.fillText("SPAWNED "+world.spawnedCount+" / GEN "+generation+(world.count>=limit?" / LIMIT":""),8,26,Math.max(1,width-16));}
    },
    dispose(){pending.length=0;world.dispose();start=undefined;latest=undefined;},
  };
};
