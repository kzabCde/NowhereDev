import { ParticleQuality,rasterSize } from "./quality";
import { paletteFor, alpha } from "../../core/colors";
import type { PointerSample, RendererFactory } from "../../core/runtime";
import { ParticleField, type ParticleSettings, type Shape, type Dimension } from "./model";
import { cameraFromValues, cameraGesture, cameraNavigationEnabled, wrapYaw, type Camera } from "./camera";
import { forceFromValues } from "./forces";
import { selectedTool,worldPoint,beginPointGesture,finishPointGesture,type PointGesture } from "./tools";
import { parseForcePoints, serializeForcePoints, type ForcePoint } from "./forcePoints";
import { ProjectedParticles, projectPoint } from "./projection";
import { createGpuParticles, particleCount, type GpuParticles, type ParticleStatus } from "./gpu";
export function createParticleRenderer(report?:(status:ParticleStatus)=>void):RendererFactory{return canvas=>{
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas 2D unavailable");
  const field=new ParticleField(1000,"sphere"),projected=new ProjectedParticles();
  let initialized=false,dimension:Dimension="2d";
  let shape:Shape="sphere",pointer:PointerSample|undefined,rotation=0,clear=true,lastBackground="",lastStatus="",gpu:GpuParticles|null=null,tried=false;
  let pending:PointerSample[]=[];
  const quality=new ParticleQuality();let previousCost=0,lastScale=1,lastGuides="",budgetWidth=0,lastRequested=0;
  let lastTool="force",lastBudget="",editedPopulation=false,gestureActive=false,lastStroke:PointerSample|undefined,pointGesture:PointGesture|undefined,pointCamera:Camera|undefined;
  const cancelGesture=()=>{pending=[];pointer=undefined;gestureActive=false;lastStroke=undefined;pointGesture=undefined;pointCamera=undefined;};
  let pointText:unknown,points:ForcePoint[]=[],activePoints:ForcePoint[]=[];
  let orbit=0,lastYaw:unknown,lastAuto=false,lastNavigation="force";
  function status(s:ParticleStatus){
    const key=[s.backend,s.requested,s.active,s.limit,s.edited,s.rasterScale].join("/");
    if(key===lastStatus)return;lastStatus=key;
    if(canvas.dataset){canvas.dataset.particleBackend=s.backend;canvas.dataset.particleCount=String(s.active);canvas.dataset.particleLimit=String(s.limit);}
    report?.(s);
  }
  return {
    navigation:{enabled:cameraNavigationEnabled,apply(gesture,values){const patch=cameraGesture(values,gesture,orbit);orbit=0;cancelGesture();clear=true;return patch;}},
    pointer(sample){pointer=sample;if(pending.length>=32)pending.splice(1,1);pending.push(sample);},
    cancelInteraction(){cancelGesture();},
    resize(){clear=true;},
    draw({width,height,pixelRatio,delta,values,manualStep,immersive,updateValues}){
      const started=performance.now();
      const nextShape=values.shape as Shape,nextDimension:Dimension=values.dimension==="3d"?"3d":"2d";
      if(values.renderBackend==="canvas"&&tried){gpu?.dispose();gpu=null;tried=false;}
      if(values.renderBackend!=="canvas"&&!tried){tried=true;gpu=createGpuParticles();}
      if(!immersive||budgetWidth===0)budgetWidth=width;
      const rasterScale=quality.update(values.renderQuality,delta,previousCost);
      let info=particleCount(Number(values.count),gpu&&values.renderBackend!=="canvas"?"webgl2":"canvas2d",values.renderQuality,budgetWidth);
      const budgetKey=[info.requested,info.limit].join("/");
      if(lastBudget!==budgetKey){
        const countChanged=lastRequested!==info.requested;
        lastBudget=budgetKey;lastRequested=info.requested;
        if(countChanged)editedPopulation=false;
        field.resize(editedPopulation?Math.min(field.count,info.limit):info.active,nextShape,rotation,nextDimension);clear=true;
      }
      if(!initialized){field.snap(nextShape,rotation,nextDimension);initialized=true;}
      if(shape!==nextShape||dimension!==nextDimension){shape=nextShape;dimension=nextDimension;clear=true;}
      if(canvas.dataset){canvas.dataset.particleDimension=dimension;canvas.dataset.particleFormation=shape;}
      const dt=manualStep?1/120:delta;
      const navigating=cameraNavigationEnabled(values),navigation=navigating?String(values.navigationMode):"force";
      const tool=selectedTool(values.interactionTool);
      if(lastNavigation!==navigation||lastTool!==tool){cancelGesture();lastNavigation=navigation;lastTool=tool;}
      if(navigating)cancelGesture();
      if(lastYaw!==values.cameraYaw||lastAuto!== (values.autoOrbit===true)){orbit=0;lastYaw=values.cameraYaw;lastAuto=values.autoOrbit===true;}
      if(dimension==="3d"&&lastAuto&&dt>0&&!pointGesture)orbit=wrapYaw(orbit+Math.max(-60,Math.min(60,Number(values.orbitSpeed??12)||0))*dt);
      const camera=cameraFromValues(values,orbit);
      if(canvas.dataset){canvas.dataset.cameraYaw=String(camera.yaw);canvas.dataset.cameraPitch=String(camera.pitch);canvas.dataset.cameraZoom=String(camera.zoom);canvas.dataset.cameraProjection=camera.projection;canvas.dataset.cameraPanX=String(camera.panX);canvas.dataset.cameraPanY=String(camera.panY);}
      const worldPointer=(sample:PointerSample)=>({...sample,...worldPoint(sample.x,sample.y,dimension,width,height,camera,Number(values.toolDepth??0))});
      rotation=(rotation+dt*Number(values.speed))%(Math.PI*2);
      if(pointText!==values.forcePoints){if(pointGesture)cancelGesture();pointText=values.forcePoints;points=parseForcePoints(pointText);activePoints=points.filter(p=>p.enabled&&p.strength>0);clear=true;}
      const forceConfig=forceFromValues(values);
      const settings:ParticleSettings={shape,dimension,forceConfig,forcePoints:activePoints,centralGravity:Number(values.centralGravity??0),spring:Number(values.spring),damping:Number(values.damping),force:Number(values.force),radius:Number(values.radius),mode:forceConfig.type,rotation};
      let kicked=false,strokeApplied=false;
      let strokeSample:PointerSample|undefined;
      for(let i=pending.length-1;i>=0;i--)if(pending[i].active){strokeSample=pending[i];break;}
      for(const sample of pending){
        if(sample.cancelled){gestureActive=false;lastStroke=undefined;pointGesture=undefined;pointCamera=undefined;continue;}
        if(!sample.active){
          if(gestureActive&&tool==="force-point"&&pointGesture&&pointCamera){
            const next=finishPointGesture(points,pointGesture,sample.x,sample.y,dimension,width,height,pointCamera,forceConfig);
            const text=serializeForcePoints(next);
            if(text!==serializeForcePoints(points)){points=next;pointText=text;activePoints=points.filter(p=>p.enabled&&p.strength>0);updateValues?.({forcePoints:text});clear=true;}
          }
          gestureActive=false;lastStroke=undefined;pointGesture=undefined;pointCamera=undefined;continue;
        }
        const p=worldPointer(sample),start=!gestureActive;
        if(start){gestureActive=true;lastStroke=undefined;}
        const moved=!lastStroke||Math.hypot((sample.x-lastStroke.x)*width,(sample.y-lastStroke.y)*height)>=2;
        if(tool==="force"){field.impulse(p,settings);kicked=true;}
        else if(tool==="explosion"&&start){field.explode(p,settings.radius,settings.force,dimension);kicked=true;}
        else if(tool==="freeze"&&start){field.freezeAt(p,settings.radius,dimension);clear=true;}
        else if(tool==="rebuild"&&start){field.snap(shape,rotation,dimension);clear=true;}
        else if(tool==="force-point"&&start){pointCamera=camera;pointGesture=beginPointGesture(points,sample.x,sample.y,dimension,width,height,camera,Number(values.toolDepth??0));}
        else if(!strokeApplied&&moved&&(tool==="brush"||tool==="erase"||tool==="distort")&&(sample===strokeSample||start&&tool==="distort")){
          if(tool==="brush")editedPopulation=field.brush(p,settings.radius,Number(values.brushAmount??64),info.limit,shape,rotation,dimension)>0||editedPopulation;
          else if(tool==="erase")editedPopulation=field.erase(p,settings.radius,dimension)>0||editedPopulation;
          else if(lastStroke){const previous=worldPointer(lastStroke);field.distort(previous,{x:p.x-previous.x,y:p.y-previous.y,z:p.z-previous.z},settings.radius,settings.force,dimension);}
          lastStroke=sample;strokeApplied=tool!=="distort"||!start;clear=true;
        }
      }
      pending=[];
      settings.forcePoints=activePoints;
      if(kicked&&dt===0)field.step(1/60,settings);
      if(dt>0)field.step(dt,settings,tool==="force"&&pointer?.active?worldPointer(pointer):undefined);
      if(canvas.dataset){canvas.dataset.forcePointCount=String(points.length);canvas.dataset.activeForcePointCount=String(activePoints.length);canvas.dataset.forcePointMarkers=String(!immersive&&values.showForcePoints!==false?points.length:0);canvas.dataset.frozenParticles=String(field.frozenCount);canvas.dataset.particleTool=tool;}
      const colors=paletteFor("particles",values),r=Number(values.size);
      if(lastBackground!==colors.background){clear=true;lastBackground=colors.background;}
      const scale=info.backend==="webgl2"?rasterScale:1;
      const raster=rasterSize(canvas.width,canvas.height,scale);
      if(lastScale!==scale){lastScale=scale;clear=true;}
      const guides=[!!immersive,values.showForcePoints!==false,!!pointer?.active].join("/");
      if(guides!==lastGuides){lastGuides=guides;clear=true;}
      projected.update(field,dimension,width,height,camera);
      if(info.backend==="webgl2"&&gpu&&!gpu.draw(projected,colors,r,pixelRatio*scale,raster.width,raster.height)){
        gpu.dispose();gpu=null;info=particleCount(Number(values.count),"canvas2d",values.renderQuality,budgetWidth);lastBudget=[info.requested,info.limit].join("/");field.resize(Math.min(field.count,info.limit),shape,rotation,dimension);projected.update(field,dimension,width,height,camera);clear=true;
      }
      if(canvas.dataset)canvas.dataset.particleRasterScale=String(info.backend==="webgl2"?scale:1);
      status({...info,active:field.count,edited:editedPopulation,rasterScale:info.backend==="webgl2"?scale:1});
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.fillStyle=values.trail&&dt>0&&!clear?alpha(colors.background,0.18):colors.background;ctx.fillRect(0,0,width,height);clear=false;
      if(info.backend==="webgl2"&&gpu){ctx.drawImage(gpu.canvas,0,0,width,height);}
      else{
        const groups=colors.custom?2:1;
        const buckets=dimension==="3d"&&camera.attenuation?4:1;
        for(let group=0;group<groups;group++)for(let bucket=0;bucket<buckets;bucket++){
          ctx.fillStyle=group===0?colors.primary:colors.secondary;
          ctx.globalAlpha=buckets===1?1:(bucket+1)/buckets;ctx.beginPath();
          for(let i=group;i<field.count;i+=groups){
            if(buckets>1&&Math.min(buckets-1,Math.floor(projected.opacity[i]*buckets))!==bucket)continue;
            const x=projected.x[i]*width,y=projected.y[i]*height,pr=r*projected.scale[i];ctx.moveTo(x+pr,y);ctx.arc(x,y,pr,0,Math.PI*2);
          }
          ctx.fill();
        }
        ctx.globalAlpha=1;
      }
      if(!immersive&&values.showForcePoints!==false){
        for(const p of points){
          const q=projectPoint(p,dimension,width,height,camera),x=q.x*width,y=q.y*height;
          const scale=dimension==="3d"?camera.zoom:1,rx=p.radius*(dimension==="3d"?Math.min(width,height):width)*scale,ry=p.radius*(dimension==="3d"?Math.min(width,height):height)*scale;
          ctx.save();ctx.globalAlpha=p.enabled?0.7:0.25;ctx.strokeStyle=colors.secondary;ctx.fillStyle=colors.primary;ctx.lineWidth=1;
          ctx.setLineDash([4,4]);ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.stroke();
          ctx.setLineDash([]);ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();ctx.font="10px monospace";ctx.fillText("F"+p.id,x+7,y-7);ctx.restore();
        }
      }
      if(!immersive&&pointer?.active&&tool!=="rebuild"){ctx.strokeStyle=colors.custom?alpha(colors.secondary,0.6):"rgba(255,255,255,0.35)";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(pointer.x*width,pointer.y*height,settings.radius*(dimension==="3d"?Math.min(width,height)*camera.zoom:width),settings.radius*(dimension==="3d"?Math.min(width,height)*camera.zoom:height),0,0,Math.PI*2);ctx.stroke();}
      previousCost=performance.now()-started;
    },
    dispose(){cancelGesture();gpu?.dispose();gpu=null;},
  };
};}
export const particleRenderer=createParticleRenderer();
