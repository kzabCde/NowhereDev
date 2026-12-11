import type { Values } from "../../core/parameters";
import type { NavigationSample } from "../../core/runtime";
export type Camera={yaw:number;pitch:number;zoom:number;panX:number;panY:number;projection:"perspective"|"orthographic";attenuation:boolean};
export const DEFAULT_CAMERA:Camera={yaw:24,pitch:-16,zoom:1,panX:0,panY:0,projection:"perspective",attenuation:true};
const bound=(v:unknown,min:number,max:number,fallback:number)=>typeof v==="number"&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export const wrapYaw=(v:number)=>((v%360)+360)%360;
export const CAMERA_DEFAULTS:Values={cameraYaw:24,cameraPitch:-16,cameraZoom:1,cameraPanX:0,cameraPanY:0,cameraProjection:"perspective",depthAttenuation:true,autoOrbit:false,orbitSpeed:12};
export function cameraFromValues(v:Values,orbit=0):Camera{
  const yaw=bound(v.cameraYaw,0,360,24);
  return {yaw:wrapYaw(yaw+(Number.isFinite(orbit)?orbit:0)),pitch:bound(v.cameraPitch,-85,85,-16),zoom:bound(v.cameraZoom,0.5,3,1),
    panX:bound(v.cameraPanX,-1,1,0),panY:bound(v.cameraPanY,-1,1,0),projection:v.cameraProjection==="orthographic"?"orthographic":"perspective",attenuation:v.depthAttenuation!==false};
}
export function cameraNavigationEnabled(v:Values){return v.dimension==="3d"&&(v.navigationMode==="orbit"||v.navigationMode==="pan");}
const round=(v:number)=>Math.round(v*1000)/1000;
export function cameraGesture(v:Values,gesture:NavigationSample,orbit=0):Values{
  if(!cameraNavigationEnabled(v))return {};
  const c=cameraFromValues(v,orbit);
  const dx=bound(gesture.dx,-0.3,0.3,0),dy=bound(gesture.dy,-0.3,0.3,0),scale=bound(gesture.scale,0.5,2,1);
  let yaw=c.yaw,pitch=c.pitch,zoom=c.zoom,panX=c.panX,panY=c.panY;
  if(gesture.kind==="drag"&&v.navigationMode==="orbit"){yaw=wrapYaw(yaw+dx*240);pitch=bound(pitch+dy*180,-85,85,-16);}
  else if(gesture.kind==="drag"||gesture.kind==="pinch"){panX=bound(panX+dx,-1,1,0);panY=bound(panY+dy,-1,1,0);}
  if(gesture.kind==="pinch"||gesture.kind==="wheel")zoom=bound(zoom*scale,0.5,3,1);
  return {cameraYaw:round(yaw),cameraPitch:round(pitch),cameraZoom:round(zoom),cameraPanX:round(panX),cameraPanY:round(panY),autoOrbit:false};
}
