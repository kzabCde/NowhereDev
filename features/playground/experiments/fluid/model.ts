import type { Parameter } from "../../core/parameters";
import type { PointerSample } from "../../core/runtime";

const option = (value: string, en: string, th: string) => ({ value, label: { en, th } });
export const fluidSchema: readonly Parameter[] = [
  { id: "resolution", kind: "select", label: { en: "Grid resolution", th: "ความละเอียดกริด" }, initial: "48", options: [option("32","Low · 32","ต่ำ · 32"),option("48","Balanced · 48","สมดุล · 48"),option("64","High · 64","สูง · 64")] },
  { id: "force", kind: "range", label: { en: "Injection force", th: "แรงฉีด" }, min: 0.1, max: 2, step: 0.1, initial: 0.8 },
  { id: "radius", kind: "range", label: { en: "Brush radius", th: "ขนาดแปรง" }, min: 0.025, max: 0.18, step: 0.005, initial: 0.075 },
  { id: "viscosity", kind: "range", label: { en: "Viscosity", th: "ความหนืด" }, min: 0, max: 0.003, step: 0.0001, initial: 0.0003 },
  { id: "diffusion", kind: "range", label: { en: "Dye diffusion", th: "การแพร่ของสี" }, min: 0, max: 0.001, step: 0.0001, initial: 0.0001 },
  { id: "dissipation", kind: "range", label: { en: "Dye decay / second", th: "การจางสีต่อวินาที" }, min: 0, max: 1, step: 0.05, initial: 0.15 },
  { id: "palette", kind: "select", label: { en: "Dye color", th: "สีของของเหลว" }, initial: "cyan", options: [option("mono","Monochrome","ขาวดำ"),option("cyan","Ice cyan","ฟ้า"),option("ember","Ember","แดงส้ม"),option("violet","Violet","ม่วง")] },
  { id: "flow", kind: "toggle", label: { en: "Velocity overlay", th: "แสดงทิศทางความเร็ว" }, initial: false },
];
export type FluidSettings = { viscosity: number; diffusion: number; dissipation: number };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Incompressible stable-fluids approximation on a square unit domain.
// Ghost-cell boundaries, implicit diffusion, pressure projection, semi-Lagrangian advection.
export class FluidField {
  readonly n: number;
  readonly stride: number;
  readonly u: Float32Array; readonly v: Float32Array; readonly dye: Float32Array;
  private readonly u0: Float32Array; private readonly v0: Float32Array; private readonly d0: Float32Array;
  private readonly p: Float32Array; private readonly div: Float32Array;
  constructor(resolution: number) {
    this.n = clamp(Math.floor(Number.isFinite(resolution) ? resolution : 48), 8, 64);
    this.stride = this.n + 2;
    const array = () => new Float32Array(this.stride ** 2);
    this.u = array(); this.v = array(); this.dye = array();
    this.u0 = array(); this.v0 = array(); this.d0 = array(); this.p = array(); this.div = array();
  }
  index(x: number, y: number) { return x + y * this.stride; }
  private boundary(b: number, a: Float32Array) {
    const n = this.n, s = this.stride;
    for (let i = 1; i <= n; i++) {
      a[i*s] = (b === 1 ? -1 : 1)*a[1+i*s];
      a[n+1+i*s] = (b === 1 ? -1 : 1)*a[n+i*s];
      a[i] = (b === 2 ? -1 : 1)*a[i+s];
      a[i+(n+1)*s] = (b === 2 ? -1 : 1)*a[i+n*s];
    }
    a[0] = (a[1]+a[s])*0.5;
    a[n+1] = (a[n]+a[n+1+s])*0.5;
    a[(n+1)*s] = (a[1+(n+1)*s]+a[n*s])*0.5;
    a[n+1+(n+1)*s] = (a[n+(n+1)*s]+a[n+1+n*s])*0.5;
  }
  private solve(b: number, out: Float32Array, src: Float32Array, a: number, c: number, iterations: number) {
    const n = this.n, s = this.stride;
    for (let k=0;k<iterations;k++) {
      for (let y=1;y<=n;y++) for (let x=1;x<=n;x++) {
        const i=x+y*s;
        out[i]=(src[i]+a*(out[i-1]+out[i+1]+out[i-s]+out[i+s]))/c;
      }
      this.boundary(b,out);
    }
  }
  private diffuse(b: number, out: Float32Array, src: Float32Array, rate: number, dt: number) {
    out.set(src);
    const a = dt*rate*this.n*this.n;
    if (a>0) this.solve(b,out,src,a,1+4*a,5);
    else this.boundary(b,out);
  }
  private project(u: Float32Array,v: Float32Array) {
    const n=this.n,s=this.stride,p=this.p,d=this.div;
    p.fill(0); d.fill(0);
    for(let y=1;y<=n;y++) for(let x=1;x<=n;x++){
      const i=x+y*s; d[i]=-0.5*(u[i+1]-u[i-1]+v[i+s]-v[i-s])/n;
    }
    this.boundary(0,d); this.boundary(0,p); this.solve(0,p,d,1,4,10);
    for(let y=1;y<=n;y++) for(let x=1;x<=n;x++){
      const i=x+y*s; u[i]-=0.5*n*(p[i+1]-p[i-1]); v[i]-=0.5*n*(p[i+s]-p[i-s]);
    }
    this.boundary(1,u); this.boundary(2,v);
  }
  private advect(b:number,out:Float32Array,src:Float32Array,u:Float32Array,v:Float32Array,dt:number){
    const n=this.n,s=this.stride;
    for(let y=1;y<=n;y++) for(let x=1;x<=n;x++){
      const i=x+y*s, px=clamp(x-dt*n*u[i],0.5,n+0.5), py=clamp(y-dt*n*v[i],0.5,n+0.5);
      const ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy,j=ix+iy*s;
      out[i]=(1-fy)*((1-fx)*src[j]+fx*src[j+1])+fy*((1-fx)*src[j+s]+fx*src[j+s+1]);
    }
    this.boundary(b,out);
  }
  inject(sample: PointerSample, radius:number, force:number){
    if(!sample.active)return;
    const n=this.n, r=Math.max(1,clamp(radius,0.015,0.2)*n), cx=1+sample.x*(n-1),cy=1+sample.y*(n-1);
    for(let y=Math.max(1,Math.floor(cy-r));y<=Math.min(n,Math.ceil(cy+r));y++)
      for(let x=Math.max(1,Math.floor(cx-r));x<=Math.min(n,Math.ceil(cx+r));x++){
        const dx=(x-cx)/r,dy=(y-cy)/r, d=dx*dx+dy*dy;
        if(d>1)continue;
        const w=(1-d)**2,i=this.index(x,y);
        this.dye[i]=clamp(this.dye[i]+0.85*w,0,4);
        this.u[i]=clamp(this.u[i]+force*w*(sample.dx*12-dy*0.2),-3,3);
        this.v[i]=clamp(this.v[i]+force*w*(sample.dy*12+dx*0.2),-3,3);
      }
  }
  seed(){
    for(let k=0;k<5;k++){
      const a=k*Math.PI*2/5;
      this.inject({x:0.5+0.18*Math.cos(a),y:0.5+0.18*Math.sin(a),dx:-0.035*Math.sin(a),dy:0.035*Math.cos(a),active:true},0.13,0.9);
    }
  }
  step(dt:number,settings:FluidSettings){
    if(!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,0.05);
    const {u,v,dye,u0,v0,d0}=this;
    this.diffuse(1,u0,u,settings.viscosity,dt); this.diffuse(2,v0,v,settings.viscosity,dt);
    this.project(u0,v0);
    this.advect(1,u,u0,u0,v0,dt); this.advect(2,v,v0,u0,v0,dt);
    this.project(u,v);
    this.diffuse(0,d0,dye,settings.diffusion,dt); this.advect(0,dye,d0,u,v,dt);
    const decay=Math.exp(-settings.dissipation*dt), drag=Math.exp(-0.15*dt);
    for(let i=0;i<dye.length;i++){
      dye[i]=clamp(dye[i]*decay,0,4); u[i]=clamp(u[i]*drag,-3,3); v[i]=clamp(v[i]*drag,-3,3);
    }
  }
}
