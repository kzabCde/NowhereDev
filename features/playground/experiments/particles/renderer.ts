import { paletteFor, alpha } from "../../core/colors";
import type { PointerSample, RendererFactory } from "../../core/runtime";
import { ParticleField, type ParticleSettings, type Shape } from "./model";
import { createGpuParticles, particleCount, type GpuParticles, type ParticleStatus } from "./gpu";
export function createParticleRenderer(report?:(status:ParticleStatus)=>void):RendererFactory{return canvas=>{
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas 2D unavailable");
  const field=new ParticleField(1000,"sphere");
  let shape:Shape="sphere",pointer:PointerSample|undefined,rotation=0,clear=true,lastBackground="",lastStatus="",gpu:GpuParticles|null=null,tried=false;
  let pending:PointerSample[]=[];
  function status(s:ParticleStatus){
    const key=[s.backend,s.requested,s.active,s.limit].join("/");
    if(key===lastStatus)return;lastStatus=key;
    if(canvas.dataset){canvas.dataset.particleBackend=s.backend;canvas.dataset.particleCount=String(s.active);canvas.dataset.particleLimit=String(s.limit);}
    report?.(s);
  }
  return {
    pointer(sample){pointer=sample;if(sample.active){if(pending.length>=16)pending.shift();pending.push(sample);}},
    cancelInteraction(){pending=[];pointer=undefined;},
    resize(){clear=true;},
    draw({width,height,pixelRatio,delta,values,manualStep}){
      const nextShape=values.shape as Shape;
      if(values.renderBackend!=="canvas"&&!tried){tried=true;gpu=createGpuParticles();}
      let info=particleCount(Number(values.count),gpu&&values.renderBackend!=="canvas"?"webgl2":"canvas2d",values.renderQuality,width);
      if(field.count!==info.active){field.resize(info.active,nextShape,rotation);clear=true;}
      if(shape!==nextShape){shape=nextShape;if(delta===0)field.snap(shape,rotation);clear=true;}
      const dt=manualStep?1/120:delta;rotation=(rotation+dt*Number(values.speed))%(Math.PI*2);
      const settings:ParticleSettings={shape,spring:Number(values.spring),damping:Number(values.damping),force:Number(values.force),radius:Number(values.radius),mode:values.mode==="attract"?"attract":"repel",rotation};
      if(pending.length){for(const sample of pending)field.impulse(sample,settings);if(dt===0)field.step(1/60,settings);pending=[];}
      if(dt>0)field.step(dt,settings,pointer);
      const colors=paletteFor("particles",values),r=Number(values.size);
      if(lastBackground!==colors.background){clear=true;lastBackground=colors.background;}
      if(info.backend==="webgl2"&&gpu&&!gpu.draw(field,colors,r,pixelRatio,canvas.width,canvas.height)){
        gpu.dispose();gpu=null;info=particleCount(Number(values.count),"canvas2d",values.renderQuality,width);field.resize(info.active,shape,rotation);clear=true;
      }
      status(info);
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.fillStyle=values.trail&&dt>0&&!clear?alpha(colors.background,0.18):colors.background;ctx.fillRect(0,0,width,height);clear=false;
      if(info.backend==="webgl2"&&gpu){ctx.drawImage(gpu.canvas,0,0,width,height);}
      else{
        const groups=colors.custom?2:1;
        for(let group=0;group<groups;group++){
          ctx.fillStyle=group===0?colors.primary:colors.secondary;ctx.beginPath();
          for(let i=group;i<field.count;i+=groups){const x=field.x[i]*width,y=field.y[i]*height;ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2);}
          ctx.fill();
        }
      }
      if(pointer?.active){ctx.strokeStyle=colors.custom?alpha(colors.secondary,0.6):"rgba(255,255,255,0.35)";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(pointer.x*width,pointer.y*height,settings.radius*width,settings.radius*height,0,0,Math.PI*2);ctx.stroke();}
    },
    dispose(){pending=[];pointer=undefined;gpu?.dispose();gpu=null;},
  };
};}
export const particleRenderer=createParticleRenderer();
