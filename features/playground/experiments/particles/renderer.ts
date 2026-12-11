import { paletteFor, alpha } from "../../core/colors";
import type { PointerSample, RendererFactory } from "../../core/runtime";
import { ParticleField, type ParticleSettings, type Shape } from "./model";
export const particleRenderer:RendererFactory=(canvas)=>{
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas 2D unavailable");
  let field=new ParticleField(1000,"sphere"),shape:Shape="sphere",pointer:PointerSample|undefined,rotation=0,clear=true,lastBackground="";
  let pending:PointerSample[]=[];
  return {
    pointer(sample){pointer=sample;if(sample.active){if(pending.length>=16)pending.shift();pending.push(sample);}},
    cancelInteraction(){pending=[];pointer=undefined;},
    resize(){clear=true;},
    draw({width,height,pixelRatio,delta,values,manualStep}){
      const nextShape=values.shape as Shape,count=Number(values.count);
      if(field.count!==count){field.resize(count,nextShape,rotation);clear=true;}
      if(shape!==nextShape){shape=nextShape;if(delta===0)field.snap(shape,rotation);clear=true;}
      rotation+=delta*Number(values.speed);
      const settings:ParticleSettings={shape,spring:Number(values.spring),damping:Number(values.damping),force:Number(values.force),radius:Number(values.radius),mode:values.mode==="attract"?"attract":"repel",rotation};
      // Paused input is a single explicit simulation step, never an animation loop.
      if(pending.length){for(const sample of pending)field.impulse(sample,settings);if(delta===0)field.step(1/60,settings);pending=[];}
      if(delta>0||manualStep)field.step(manualStep?1/120:delta,settings,pointer);
      const colors=paletteFor("particles",values);
      if(lastBackground!==colors.background){clear=true;lastBackground=colors.background;}
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.fillStyle=values.trail&&delta>0&&!clear?alpha(colors.background,0.18):colors.background;ctx.fillRect(0,0,width,height);clear=false;
      const ink=colors.primary;
      ctx.fillStyle=ink;const r=Number(values.size);
      const groups=colors.custom?2:1;
      for(let group=0;group<groups;group++){
        ctx.fillStyle=group===0?ink:colors.secondary;ctx.beginPath();
        for(let i=group;i<field.count;i+=groups){const x=field.x[i]*width,y=field.y[i]*height;ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2);}
        ctx.fill();
      }
      if(pointer?.active){ctx.strokeStyle=colors.custom?alpha(colors.secondary,0.6):"rgba(255,255,255,0.35)";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(pointer.x*width,pointer.y*height,settings.radius*width,settings.radius*height,0,0,Math.PI*2);ctx.stroke();}
    },
    dispose(){pending=[];pointer=undefined;},
  };
};
