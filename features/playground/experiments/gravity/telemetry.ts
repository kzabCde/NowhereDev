import type { BodySnapshot } from "./physics";
export const MAX_POPULATION_SAMPLES=120;
export type PopulationSample={time:number;count:number};
export type Telemetry={count:number;limit:number;collisions:number;spawned:number;fragments:number;generation:number;elapsed:number;fps:number|null;walls:number;history:readonly PopulationSample[]};
export class TelemetryHistory{
  private samples:PopulationSample[]=[];
  private lastReport=-Infinity;
  private frames=0;
  private windowStart:number|null=null;
  private fps:number|null=null;
  update(now:number,delta:number,bodies:readonly BodySnapshot[],stats:{elapsed:number;collisions:number;spawned:number;fragments:number;walls:number},limit:number):Telemetry|null{
    const last=this.samples[this.samples.length-1];
    if(!last||stats.elapsed-last.time>=0.5){this.samples.push({time:stats.elapsed,count:bodies.length});if(this.samples.length>MAX_POPULATION_SAMPLES)this.samples.shift();}
    else if(delta===0&&last.count!==bodies.length)this.samples[this.samples.length-1]={time:stats.elapsed,count:bodies.length};
    if(delta>0){
      if(this.windowStart===null||now-this.windowStart>2000){this.windowStart=now;this.frames=0;this.fps=null;}
      this.frames++;
      if(now-this.windowStart>=500){this.fps=Math.round((this.frames-1)*1000/(now-this.windowStart));this.windowStart=now;this.frames=1;}
    }else{this.windowStart=null;this.frames=0;this.fps=null;}
    if(delta>0&&now-this.lastReport<250)return null;
    this.lastReport=now;
    return {count:bodies.length,limit,collisions:stats.collisions,spawned:stats.spawned,fragments:stats.fragments,generation:bodies.reduce((n,b)=>Math.max(n,b.generation),0),elapsed:stats.elapsed,fps:this.fps,walls:stats.walls,history:this.samples.slice()};
  }
  clear(){this.samples=[];this.lastReport=-Infinity;this.frames=0;this.windowStart=null;this.fps=null;}
}
