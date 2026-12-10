import { paletteFor, blend, alpha } from "../../core/colors";
import type { PointerSample, RendererFactory } from "../../core/runtime";
import { multiplicationFromValues, roomCoordinates, type GravitySettings } from "./model";
import { GravityWorld } from "./physics";
import { shapeFromValues } from "./shapes";
import { worldFromValues } from "./world";
import { TelemetryHistory, type Telemetry } from "./telemetry";
import { visualSettings, bodyColor, paintBody, VisualHistory, renderBudget } from "./visuals";
export function createGravityRenderer(report?:(stats:Telemetry)=>void):RendererFactory{return canvas=>{
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas 2D unavailable");
  const world=new GravityWorld(),history=new VisualHistory(),telemetry=new TelemetryHistory();let seeded=false,lastWorld="";
  let start:PointerSample|undefined,latest:PointerSample|undefined;
  const pending:PointerSample[]=[];
  let activeTool="spawn",gestureTool="spawn";
  return {
    pointer(sample){if(pending.length>=64)pending.splice(1,1);pending.push(sample);},
    cancelInteraction(){pending.length=0;world.releaseGrab();start=latest=undefined;},
    draw({width,height,pixelRatio,delta,values,manualStep,immersive}){
      const settings:GravitySettings={gravity:Number(values.gravity),restitution:Number(values.restitution),friction:Number(values.friction),drag:Number(values.drag)};
      const limit=Number(values.limit);world.configure(settings);world.configureWorld(worldFromValues(values));world.configureShape(shapeFromValues(values));world.configureMultiplication(multiplicationFromValues(values));world.configureMode(Number(values.centralAttraction??0),values.fragmentation===true);world.trim(limit);
      if(!seeded){world.seed(values.fragmentation===true?Number(values.radius):undefined);seeded=true;world.trim(limit);}
      const tool=String(values.tool??"spawn"),strength=Number(values.toolStrength??1),radius=Number(values.toolRadius??0.2);
      const point=(sample:PointerSample)=>{const [x,y]=roomCoordinates(sample.x,sample.y,width,height);return {x,y};};
      if(activeTool!==tool){world.releaseGrab();start=latest=undefined;pending.length=0;activeTool=tool;}
      for(const sample of pending){
        if(sample.active){
          const p=point(sample);
          if(!start){
            start=sample;gestureTool=tool;
            if(tool==="grab")world.beginGrab(p);
            if(tool==="erase")world.eraseAt(p);
            if(tool==="freeze")world.toggleFreeze(p);
            if(tool==="attract"||tool==="repel"||tool==="wind")world.applyToolImpulse(p,tool,radius,strength,1/60);
          }
          latest=sample;
          if(gestureTool==="grab")world.moveGrab(p);
        }else{
          if(start&&!sample.cancelled){
            const a=point(start),b=point(latest??start),velocity={x:(b.x-a.x)*6,y:(b.y-a.y)*6};
            if(gestureTool==="spawn")world.spawn(a.x,a.y,Number(values.radius),velocity.x,velocity.y,limit);
            if(gestureTool==="launch")world.launchAt(a,velocity,strength);
            if(gestureTool==="wall")world.addWall(a,b,Number(values.wallThickness??0.02));
            if(gestureTool==="wind"&&Math.hypot(velocity.x,velocity.y)>0.01)world.applyToolImpulse(b,"wind",radius,strength,0.05,velocity);
          }
          world.releaseGrab();start=latest=undefined;
        }
      }
      pending.length=0;
      if(start&&latest&&delta>0&&(gestureTool==="attract"||gestureTool==="repel"||gestureTool==="wind")){
        const a=point(start),b=point(latest),v={x:b.x-a.x,y:b.y-a.y};
        world.applyToolImpulse(b,gestureTool,radius,strength,delta,Math.hypot(v.x,v.y)>0.001?v:{x:1,y:0});
      }
      if(delta>0||manualStep)world.advance(manualStep?1/120:delta,settings);
      // External events are separate from the per-step multiplication queue.
      const events=world.drainCollisions(),bodies=world.bodies,budget=renderBudget(visualSettings(values),bodies.length,values.renderQuality,width),visual=budget.visual;
      const worldKey=[values.boundary,values.worldOrientation,values.obstacles].join("/");
      if(worldKey!==lastWorld){history.clearTrails();lastWorld=worldKey;}
      history.update(bodies,events,visual.trailLength,delta>0||!!manualStep,visual.trails);
      if(report){const stats=telemetry.update(performance.now(),delta,bodies,world.stats,limit);if(stats&&!immersive)report(stats);}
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
      if(visual.grid){ctx.beginPath();ctx.strokeStyle=colors.custom?blend(colors.background,colors.secondary,0.16):"#292e31";
      for(let i=1;i<10;i++){const p=i*side/10;ctx.moveTo(ox+p,oy);ctx.lineTo(ox+p,oy+side);ctx.moveTo(ox,oy+p);ctx.lineTo(ox+side,oy+p);}
      ctx.stroke();}ctx.restore();
      ctx.strokeStyle=colors.secondary;ctx.fillStyle=blend(colors.background,colors.secondary,0.25);
      for(const obstacle of world.obstacleOutlines){path(obstacle);ctx.fill();ctx.stroke();}
      ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineWidth=1.4;
      if(visual.trails){
        ctx.save();ctx.lineWidth=Math.max(0.5,visual.lineWidth);
        for(const [index,b] of bodies.entries()){
          const points=history.path(b.id),color=bodyColor(b,index,colors,visual.behavior,history.impact(b.id));
          for(let i=0;i<points.length-1;i+=budget.trailStride){
            const j=Math.min(points.length-1,i+budget.trailStride);
            ctx.strokeStyle=alpha(color,visual.opacity*0.65*j/points.length);
            ctx.beginPath();ctx.moveTo(ox+points[i].x*side,oy+points[i].y*side);ctx.lineTo(ox+points[j].x*side,oy+points[j].y*side);ctx.stroke();
          }
        }
        ctx.restore();
      }
      for(const [index,b] of bodies.entries()){
        const x=ox+b.x*side,y=oy+b.y*side,r=b.r*side;
        const color=bodyColor(b,index,colors,visual.behavior,history.impact(b.id));
        paintBody(ctx,b,x,y,r,color,colors,visual);
        if(values.vectors){ctx.strokeStyle=colors.secondary;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+b.vx*side*0.08,y+b.vy*side*0.08);ctx.stroke();}
      }
      ctx.fillStyle=ink;
      if(start&&latest){
        ctx.strokeStyle=colors.secondary;
        const [x,y]=roomCoordinates(start.x,start.y,width,height),[ex,ey]=roomCoordinates(latest.x,latest.y,width,height);
        ctx.beginPath();if(["attract","repel","wind"].includes(gestureTool))ctx.arc(ox+ex*side,oy+ey*side,radius*side,0,Math.PI*2);else{ctx.moveTo(ox+x*side,oy+y*side);ctx.lineTo(ox+ex*side,oy+ey*side);}ctx.stroke();
      }
      if(!immersive&&values.showHud!==false){ctx.font="11px monospace";ctx.fillText(world.count+"/"+limit+" BODIES",8,12,Math.max(1,width-16));
      if(values.multiply){const generation=bodies.reduce((max,b)=>Math.max(max,b.generation),0);ctx.fillText("SPAWNED "+world.spawnedCount+" / GEN "+generation+(world.count>=limit?" / LIMIT":""),8,26,Math.max(1,width-16));}}
    },
    dispose(){pending.length=0;history.clear();telemetry.clear();world.dispose();start=undefined;latest=undefined;},
  };
};
}
export const gravityRenderer=createGravityRenderer();
