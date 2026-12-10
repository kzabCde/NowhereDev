import { paletteFor, hexToRgb } from "../../core/colors";
import type { RendererFactory } from "../../core/runtime";
import { shadeSphere, type MaterialSettings } from "./model";
export const materialRenderer:RendererFactory=canvas=>{
  const ctx=canvas.getContext("2d"),buffer=document.createElement("canvas"),bc=buffer.getContext("2d");
  if(!ctx||!bc)throw new Error("Canvas 2D unavailable");
  let resolution=0,image:ImageData|undefined,signature="";
  let rotation=0;
  return {
    draw({width,height,pixelRatio,delta,values}){
      rotation=(rotation+delta*Number(values.speed))%(Math.PI*2);
      const n=Number(values.quality);
      if(n!==resolution){resolution=n;buffer.width=buffer.height=n;image=bc.createImageData(n,n);signature="";}
      const s:MaterialSettings={material:String(values.material),roughness:Number(values.roughness),metallic:Number(values.metallic),ior:Number(values.ior),light:Number(values.light),angle:Number(values.angle)*Math.PI/180+rotation};
      const colors=paletteFor("shader",values),primary=hexToRgb(colors.primary),secondary=hexToRgb(colors.secondary);
      const key=JSON.stringify([s,colors.custom,colors.primary,colors.secondary]);
      if(signature!==key&&image){
        for(let y=0;y<n;y++)for(let x=0;x<n;x++){
          const rgb=shadeSphere((x+0.5)/n*2-1,1-(y+0.5)/n*2,s),i=(x+y*n)*4;
          if(rgb&&colors.custom){
            const luminance=(rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722)/255;
            const t=luminance*luminance;
            for(let c=0;c<3;c++)image.data[i+c]=(primary[c]*(1-t)+secondary[c]*t)*luminance;
          }else{image.data[i]=rgb?.[0]??0;image.data[i+1]=rgb?.[1]??0;image.data[i+2]=rgb?.[2]??0;}
          image.data[i+3]=rgb?255:0;
        }
        bc.putImageData(image,0,0);signature=key;
      }
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.fillStyle=colors.background;ctx.fillRect(0,0,width,height);
      if(values.grid){ctx.strokeStyle=colors.custom?colors.secondary:"#272a2d";ctx.lineWidth=1;ctx.beginPath();
        for(let x=0;x<width;x+=32){ctx.moveTo(x,0);ctx.lineTo(x,height);}
        for(let y=0;y<height;y+=32){ctx.moveTo(0,y);ctx.lineTo(width,y);}
        ctx.stroke();
      }
      const side=Math.min(width,height)*0.8;
      ctx.imageSmoothingEnabled=true;ctx.drawImage(buffer,(width-side)/2,(height-side)/2,side,side);
      ctx.fillStyle=colors.custom?colors.secondary:"#9ca3a5";ctx.font="11px monospace";ctx.fillText(s.material.toUpperCase()+" / CPU "+n+"²",12,height-12,Math.max(1,width-24));
    },
    dispose(){buffer.width=buffer.height=1;image=undefined;signature="";},
  };
};
