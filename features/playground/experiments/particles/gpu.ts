import { hexToRgb, type Palette } from "../../core/colors";
import { MAX_PARTICLES, CPU_PARTICLE_LIMIT, boundedCount } from "./pool";
import type { ProjectedParticles } from "./projection";

export type ParticleBackend="webgl2"|"canvas2d";
export type ParticleStatus={backend:ParticleBackend;requested:number;active:number;limit:number;edited?:boolean;rasterScale?:number};
export function particleBudget(backend:ParticleBackend,quality:unknown,width:number){
  if(backend==="canvas2d")return CPU_PARTICLE_LIMIT;
  if(quality==="high")return MAX_PARTICLES;
  if(quality==="low")return CPU_PARTICLE_LIMIT;
  if(quality==="balanced")return 15000;
  return width<480?CPU_PARTICLE_LIMIT:15000;
}
export function particleCount(requested:number,backend:ParticleBackend,quality:unknown,width:number):ParticleStatus{
  const limit=particleBudget(backend,quality,width),count=boundedCount(requested);
  return {backend,requested:count,active:Math.min(count,limit),limit};
}
const vertex=`#version 300 es
layout(location=0) in vec4 position;
uniform float diameter;
uniform float maxDiameter;
uniform vec3 primary;
uniform vec3 secondary;
flat out mediump vec3 ink;
flat out mediump float opacity;
void main(){
  gl_Position=vec4(position.x*2.0-1.0,1.0-position.y*2.0,0.0,1.0);
  gl_PointSize=clamp(diameter*position.z,1.0,maxDiameter);
  opacity=position.w;
  ink=(gl_VertexID % 2 == 0)?primary:secondary;
}`;
const fragment=`#version 300 es
precision mediump float;
flat in mediump vec3 ink;
flat in mediump float opacity;
out vec4 color;
void main(){
  vec2 p=gl_PointCoord*2.0-1.0;
  float r=length(p);
  if(r>1.0) discard;
  color=vec4(ink,opacity*(1.0-smoothstep(0.75,1.0,r)));
}`;
export type GpuParticles={canvas:HTMLCanvasElement;draw:(field:ProjectedParticles,colors:Palette,radius:number,pixelRatio:number,width:number,height:number)=>boolean;dispose:()=>void};
// An internal WebGL canvas is composited onto the existing 2D presentation canvas.
// Capture/export, trails, pointer coordinates, resize and fullscreen retain the same DOM surface.
export function createGpuParticles():GpuParticles|null{
  if(typeof document==="undefined"||typeof WebGL2RenderingContext==="undefined")return null;
  const canvas=document.createElement("canvas");
  let gl:WebGL2RenderingContext|null;
  try{gl=canvas.getContext("webgl2",{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true,depth:false,stencil:false});}catch{return null;}
  if(!gl)return null;
  const g=gl,shaders:WebGLShader[]=[];
  let program:WebGLProgram|null=null,buffer:WebGLBuffer|null=null,vao:WebGLVertexArrayObject|null=null,lost=false,disposed=false;
  const lose=(event:Event)=>{event.preventDefault();lost=true;};
  canvas.addEventListener("webglcontextlost",lose);
  const dispose=()=>{
    if(disposed)return;disposed=true;
    canvas.removeEventListener("webglcontextlost",lose);
    if(buffer)g.deleteBuffer(buffer);if(vao)g.deleteVertexArray(vao);if(program)g.deleteProgram(program);
    for(const shader of shaders)g.deleteShader(shader);
    // Release the detached context promptly; presentation canvas remains untouched.
    g.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.width=1;canvas.height=1;
  };
  try{
    function compile(type:number,source:string){
      const shader=g.createShader(type);if(!shader)throw Error("shader allocation");shaders.push(shader);
      g.shaderSource(shader,source);g.compileShader(shader);
      if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error("shader compilation");return shader;
    }
    program=g.createProgram();if(!program)throw Error("program allocation");
    g.attachShader(program,compile(g.VERTEX_SHADER,vertex));g.attachShader(program,compile(g.FRAGMENT_SHADER,fragment));g.linkProgram(program);
    if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error("program link");
    buffer=g.createBuffer();vao=g.createVertexArray();if(!buffer||!vao)throw Error("buffer allocation");
    g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,buffer);g.bufferData(g.ARRAY_BUFFER,MAX_PARTICLES*4*4,g.DYNAMIC_DRAW);
    g.enableVertexAttribArray(0);g.vertexAttribPointer(0,4,g.FLOAT,false,0,0);
    const maxDiameter=g.getUniformLocation(program,"maxDiameter"),diameter=g.getUniformLocation(program,"diameter"),primary=g.getUniformLocation(program,"primary"),secondary=g.getUniformLocation(program,"secondary");
    const range=g.getParameter(g.ALIASED_POINT_SIZE_RANGE) as Float32Array;
    if(g.getError()!==g.NO_ERROR)throw Error("GPU initialization");
    const maxSize=range[1],staging=new Float32Array(MAX_PARTICLES*4);let firstDraw=true;
    const rgb=(hex:string)=>hexToRgb(hex).map(v=>v/255);
    let lastPrimary="",lastSecondary="",a:number[]=[],b:number[]=[];
    return {canvas,draw(field,colors,radius,pixelRatio,width,height){
      if(disposed||lost||g.isContextLost())return false;
      try{
        const w=Math.max(1,Math.floor(width)),h=Math.max(1,Math.floor(height));
        if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
        if(g.isContextLost())return false;
        g.viewport(0,0,w,h);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
        g.useProgram(program);g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,buffer);
        for(let i=0;i<field.count;i++){staging[i*4]=field.x[i];staging[i*4+1]=field.y[i];staging[i*4+2]=field.scale[i];staging[i*4+3]=field.opacity[i];}
        g.bufferSubData(g.ARRAY_BUFFER,0,staging,0,field.count*4);
        g.uniform1f(maxDiameter,maxSize);g.uniform1f(diameter,Math.min(maxSize,Math.max(1,radius*2*pixelRatio)));
        const secondaryColor=colors.custom?colors.secondary:colors.primary;
        if(lastPrimary!==colors.primary){lastPrimary=colors.primary;a=rgb(lastPrimary);}
        if(lastSecondary!==secondaryColor){lastSecondary=secondaryColor;b=rgb(lastSecondary);}
        g.uniform3f(primary,a[0],a[1],a[2]);g.uniform3f(secondary,b[0],b[1],b[2]);
        // Premultiplied framebuffer for correct alpha when compositing onto the opaque 2D canvas.
        g.enable(g.BLEND);g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA);
        g.drawArrays(g.POINTS,0,field.count);
        if(firstDraw){firstDraw=false;if(g.getError()!==g.NO_ERROR)return false;}
        return !lost&&!g.isContextLost();
      }catch{return false;}
    },dispose};
  }catch{dispose();return null;}
}
