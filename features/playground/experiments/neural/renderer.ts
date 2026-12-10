import { paletteFor, blend, alpha } from "../../core/colors";
import type { RendererFactory } from "../../core/runtime";
import { generateDataset, NeuralNetwork, MAX_EPOCHS, type Activation, type Dataset, type Metrics, type Sample } from "./model";
export function createNeuralRenderer(report:(metrics:Metrics)=>void):RendererFactory{
  return canvas=>{
    const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas 2D unavailable");
    let network:NeuralNetwork|undefined,data:Sample[]=[],signature="",metric:Metrics={epoch:0,loss:0,accuracy:0},initial=metric,lastReported=-1;
    const n=36;
    const boundary=new Float32Array(n*n);
    let boundaryEpoch=-1,boundaryVisible=false;
    return {
      draw({width,height,pixelRatio,delta,values,manualStep}){
        const key=[values.dataset,values.activation,values.hidden,values.samples,values.noise,values.seed].join("/");
        if(key!==signature||!network){
          data=generateDataset(values.dataset as Dataset,Number(values.samples),Number(values.noise),Number(values.seed));
          network=new NeuralNetwork(Number(values.hidden),values.activation as Activation,Number(values.seed)+101);
          metric=network.metrics(data);initial=metric;signature=key;lastReported=-1;boundaryEpoch=-1;
        }
        const steps=manualStep?1:delta>0?Number(values.steps):0;
        for(let i=0;i<steps&&network.epoch<MAX_EPOCHS;i++)metric=network.train(data,Number(values.rate));
        if(lastReported<0||metric.epoch-lastReported>=16||manualStep||delta===0||metric.epoch===MAX_EPOCHS&&lastReported!==MAX_EPOCHS){
          if(lastReported!==metric.epoch){report(metric);lastReported=metric.epoch;}
        }
        const colors=paletteFor("neural",values);
        ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
        ctx.fillStyle=colors.background;ctx.fillRect(0,0,width,height);
        const side=Math.max(1,Math.min(width-24,height*0.72)),ox=(width-side)/2,oy=18;
        if(values.boundary){
          if(boundaryEpoch!==network.epoch||!boundaryVisible){
            for(let y=0;y<n;y++)for(let x=0;x<n;x++)boundary[x+y*n]=network.predict((x+0.5)/n*2-1,1-(y+0.5)/n*2);
            boundaryEpoch=network.epoch;
          }
          const cell=side/n;
          for(let y=0;y<n;y++)for(let x=0;x<n;x++){
            const p=boundary[x+y*n];
            ctx.fillStyle=p>=0.5?alpha(colors.custom?colors.primary:"#6fdeec",0.12+0.42*(p-0.5)*2):alpha(colors.secondary,0.12+0.42*(0.5-p)*2);
            ctx.fillRect(ox+x*cell,oy+y*cell,cell+0.35,cell+0.35);
          }
        }
        boundaryVisible=Boolean(values.boundary);
        ctx.strokeStyle=colors.custom?blend(colors.background,colors.secondary,0.65):"#72787b";ctx.lineWidth=1;ctx.strokeRect(ox,oy,side,side);
        ctx.strokeStyle=colors.custom?blend(colors.background,colors.secondary,0.4):"#52575a";ctx.beginPath();ctx.moveTo(ox+side/2,oy);ctx.lineTo(ox+side/2,oy+side);ctx.moveTo(ox,oy+side/2);ctx.lineTo(ox+side,oy+side/2);ctx.stroke();
        for(const s of data){
          const x=ox+(s.x+1)*side/2,y=oy+(1-s.y)*side/2;
          ctx.beginPath();
          if(s.label===1){ctx.arc(x,y,2.5,0,Math.PI*2);ctx.fillStyle=colors.primary;}
          else{ctx.rect(x-2,y-2,4,4);ctx.fillStyle=colors.secondary;}
          ctx.fill();ctx.strokeStyle=colors.background;ctx.lineWidth=0.7;ctx.stroke();
        }
        const top=oy+side+20,plotHeight=Math.max(12,height-top-18),left=14,plotWidth=Math.max(1,width-28);
        const history=[initial,...network.history,metric],maxLoss=Math.max(1,...history.map(m=>m.loss));
        ctx.strokeStyle=colors.custom?blend(colors.background,colors.secondary,0.4):"#41464a";ctx.strokeRect(left,top,plotWidth,plotHeight);
        ctx.strokeStyle=colors.custom?colors.primary:"#e8e8e5";ctx.lineWidth=1.25;ctx.beginPath();
        history.forEach((m,i)=>{const x=left+m.epoch/Math.max(1,metric.epoch)*plotWidth,y=top+(1-m.loss/maxLoss)*plotHeight;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
        ctx.stroke();
        ctx.font="10px monospace";ctx.fillStyle=colors.custom?colors.secondary:"#b8bdbf";
        ctx.fillText("TRAIN LOSS / "+metric.loss.toFixed(4),left,top-5,plotWidth);
      },
      dispose(){network=undefined;data=[];},
    };
  };
}
