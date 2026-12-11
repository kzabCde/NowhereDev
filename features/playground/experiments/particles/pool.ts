export const MAX_PARTICLES=30_000;
export const CPU_PARTICLE_LIMIT=5_000;
export const PARTICLE_STEP=1/120;
export const MAX_SUBSTEPS=6;
export function boundedCount(value:number,limit=MAX_PARTICLES){
  return Math.max(1,Math.min(MAX_PARTICLES,limit,Math.floor(Number.isFinite(value)?value:1000)));
}
export function seededRandom(seed:number){
  let state=(Number.isFinite(seed)?seed:1)>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
// Fixed-memory, bounded 2D uniform grid. Rebuild only when a local-neighbor tool needs it.
// Linked cell lists reuse arrays; each particle belongs to exactly one cell.
export class SpatialHash {
  private readonly heads:Int32Array;
  private readonly next=new Int32Array(MAX_PARTICLES);
  readonly cells:number;
  constructor(cells=32){
    this.cells=Math.max(4,Math.min(128,Math.floor(Number.isFinite(cells)?cells:32)));
    this.heads=new Int32Array(this.cells*this.cells);this.heads.fill(-1);
  }
  private cell(v:number){return Math.max(0,Math.min(this.cells-1,Math.floor((Number.isFinite(v)?v:0.5)*this.cells)));}
  rebuild(x:Float32Array,y:Float32Array,count:number){
    this.heads.fill(-1);
    const n=Math.min(boundedCount(count),x.length,y.length);
    for(let i=0;i<n;i++){
      const cell=this.cell(y[i])*this.cells+this.cell(x[i]);
      this.next[i]=this.heads[cell];this.heads[cell]=i;
    }
  }
  query(x:Float32Array,y:Float32Array,cx:number,cy:number,radius:number,visit:(index:number)=>void,limit=MAX_PARTICLES){
    if(![cx,cy,radius].every(Number.isFinite)||radius<=0||limit<=0)return 0;
    const r=Math.min(2,radius),r2=r*r,n=Math.min(MAX_PARTICLES,Math.floor(limit));let found=0;
    for(let row=this.cell(cy-r);row<=this.cell(cy+r);row++)for(let col=this.cell(cx-r);col<=this.cell(cx+r);col++){
      for(let i=this.heads[row*this.cells+col];i>=0;i=this.next[i]){
        const dx=x[i]-cx,dy=y[i]-cy;
        if(dx*dx+dy*dy<=r2){visit(i);if(++found>=n)return found;}
      }
    }
    return found;
  }
}
