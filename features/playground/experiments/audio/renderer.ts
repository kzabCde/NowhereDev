import { paletteFor, blend } from "../../core/colors";
import type { RendererFactory } from "../../core/runtime";
import { demoSignal, FFT_SIZE, spectrumBands } from "./model";
import type { AudioSource } from "./source";
export function createAudioRenderer(source:AudioSource):RendererFactory{
  return canvas=>{
    const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas 2D unavailable");
    const frequency=new Uint8Array(FFT_SIZE/2),wave=new Uint8Array(FFT_SIZE);
    return {
      draw({width,height,pixelRatio,elapsed,values}){
        const colors=paletteFor("audio",values);
        const gain=Number(values.gain),bands=Number(values.bands);
        if(!source.read(frequency,wave,Number(values.smoothing)))demoSignal(elapsed,frequency,wave);
        ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
        ctx.fillStyle=colors.background;ctx.fillRect(0,0,width,height);
        if(values.grid){
          ctx.strokeStyle=colors.custom?blend(colors.background,colors.secondary,0.16):"#292e31";ctx.lineWidth=1;ctx.beginPath();
          for(let x=0;x<width;x+=32){ctx.moveTo(x,0);ctx.lineTo(x,height);}
          for(let y=0;y<height;y+=32){ctx.moveTo(0,y);ctx.lineTo(width,y);}
          ctx.stroke();
        }
        const ink=colors.primary;
        ctx.fillStyle=ink;ctx.strokeStyle=ink;ctx.lineWidth=1.5;
        if(values.mode==="wave"){
          if(colors.custom){const gradient=ctx.createLinearGradient(0,0,width,0);gradient.addColorStop(0,colors.primary);gradient.addColorStop(1,colors.secondary);ctx.strokeStyle=gradient;}
          ctx.beginPath();
          for(let i=0;i<wave.length;i+=4){
            const x=i/(wave.length-4)*width,y=height/2+Math.max(-1,Math.min(1,(wave[i]-128)/128*gain))*height*0.4;
            if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          }
          ctx.stroke();
        }else{
          const levels=spectrumBands(frequency,bands,gain);
          if(values.mode==="radial"){
            const r=Math.min(width,height)*0.18,extent=Math.min(width,height)*0.28;
            if(colors.custom){const gradient=ctx.createRadialGradient(width/2,height/2,r,width/2,height/2,r+extent);gradient.addColorStop(0,colors.primary);gradient.addColorStop(1,colors.secondary);ctx.strokeStyle=gradient;}
            ctx.beginPath();
            for(let i=0;i<levels.length;i++){
              const a=i/levels.length*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
              ctx.moveTo(width/2+r*c,height/2+r*s);ctx.lineTo(width/2+(r+levels[i]*extent)*c,height/2+(r+levels[i]*extent)*s);
            }
            ctx.stroke();
          }else{
            const cell=width/levels.length;
            for(let i=0;i<levels.length;i++){const h=levels[i]*height*0.78;if(colors.custom)ctx.fillStyle=blend(colors.primary,colors.secondary,i/Math.max(1,levels.length-1));ctx.fillRect(i*cell,height-18-h,Math.max(0.5,cell-2),h);}
          }
        }
        ctx.fillStyle=colors.primary;ctx.font="11px monospace";ctx.fillText(source.mode.toUpperCase()+" / FFT "+FFT_SIZE,12,13,Math.max(1,width-24));
      },
      dispose(){ /* source lifecycle belongs to the experiment, not canvas resets */ },
    };
  };
}
