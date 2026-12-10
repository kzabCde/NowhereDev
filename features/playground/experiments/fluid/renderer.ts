import type { PointerSample, RendererFactory } from "../../core/runtime";
import { FluidField } from "./model";
const colors: Record<string, [number,number,number]> = { mono:[235,235,235],cyan:[82,224,239],ember:[255,116,62],violet:[187,151,255] };

export const fluidRenderer: RendererFactory = (canvas) => {
  const ctx=canvas.getContext("2d");
  const buffer=document.createElement("canvas"), imageCtx=buffer.getContext("2d");
  if(!ctx||!imageCtx)throw new Error("Canvas 2D unavailable");
  let field=new FluidField(48); field.seed();
  let image=imageCtx.createImageData(field.n,field.n);
  buffer.width=buffer.height=field.n;
  const pending: PointerSample[]=[];
  return {
    pointer(sample){ if(sample.active){ if(pending.length>=64)pending.shift(); pending.push(sample); } },
    draw({width,height,pixelRatio,delta,values}){
      const n=Number(values.resolution);
      if(n!==field.n){field=new FluidField(n);field.seed();buffer.width=buffer.height=field.n;image=imageCtx.createImageData(field.n,field.n);}
      for(const sample of pending)field.inject(sample,Number(values.radius),Number(values.force));
      pending.length=0;
      if(delta>0)field.step(delta,{viscosity:Number(values.viscosity),diffusion:Number(values.diffusion),dissipation:Number(values.dissipation)});
      const ink=colors[String(values.palette)]??colors.cyan;
      for(let y=0;y<field.n;y++)for(let x=0;x<field.n;x++){
        const d=1-Math.exp(-field.dye[field.index(x+1,y+1)]*2.3),i=(x+y*field.n)*4;
        image.data[i]=16+(ink[0]-16)*d;image.data[i+1]=19+(ink[1]-19)*d;image.data[i+2]=21+(ink[2]-21)*d;image.data[i+3]=255;
      }
      imageCtx.putImageData(image,0,0);
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);ctx.imageSmoothingEnabled=true;
      ctx.drawImage(buffer,0,0,width,height);
      if(values.flow){
        ctx.strokeStyle="rgba(255,255,255,0.55)";ctx.lineWidth=1;ctx.beginPath();
        for(let y=2;y<=field.n;y+=4)for(let x=2;x<=field.n;x+=4){
          const i=field.index(x,y),px=(x-0.5)/field.n*width,py=(y-0.5)/field.n*height;
          ctx.moveTo(px,py);ctx.lineTo(px+field.u[i]*20,py+field.v[i]*20);
        }
        ctx.stroke();
      }
    },
    dispose(){pending.length=0;buffer.width=buffer.height=1;},
  };
};
