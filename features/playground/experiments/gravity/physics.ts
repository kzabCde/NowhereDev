import { Bodies, Body, Composite, Engine, Events } from "matter-js";
import { DEFAULT_GRAVITY, FIXED_STEP, MAX_BODIES, type GravitySettings } from "./model";

// Keep physics in a fixed 1000-unit room; resize only affects the canvas projection.
// Matter velocity is expressed in units per base frame (1/60 s).
const SIZE=1000, VELOCITY_SCALE=SIZE/60, MAX_SPEED=4, WALL=160;
const MAX_EVENTS=512;
const bound=(v:number,lo:number,hi:number,fallback=0)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:fallback));
export type BodySnapshot={id:number;x:number;y:number;vx:number;vy:number;r:number;angle:number;angularVelocity:number};
export type CollisionEvent={phase:"start"|"end";kind:"wall"|"body";a:number;b:number;impact:number;normal:{x:number;y:number};time:number};
export type SpawnResult={id:number}|null;

export class GravityWorld {
  private readonly engine=Engine.create({enableSleeping:false,positionIterations:8,velocityIterations:6,constraintIterations:2});
  private readonly walls:Body[];
  private readonly dynamic:Body[]=[];
  private settings:GravitySettings={...DEFAULT_GRAVITY};
  private readonly events:CollisionEvent[]=[];
  private accumulator=0;
  private disposed=false;

  constructor(){
    this.walls=[
      Bodies.rectangle(-WALL/2,SIZE/2,WALL,SIZE+WALL*2,{isStatic:true,label:"wall:left"}),
      Bodies.rectangle(SIZE+WALL/2,SIZE/2,WALL,SIZE+WALL*2,{isStatic:true,label:"wall:right"}),
      Bodies.rectangle(SIZE/2,-WALL/2,SIZE,WALL,{isStatic:true,label:"wall:top"}),
      Bodies.rectangle(SIZE/2,SIZE+WALL/2,SIZE,WALL,{isStatic:true,label:"wall:bottom"}),
    ];
    Composite.add(this.engine.world,this.walls);
    this.applySettings(this.settings);
    // Capture contact transitions only, not every frame of a persistent overlap.
    // Queue immutable event data; future spawn rules must consume it outside Engine.update.
    Events.on(this.engine,"collisionStart",event=>this.capture("start",event.pairs,event.timestamp));
    Events.on(this.engine,"collisionEnd",event=>this.capture("end",event.pairs,event.timestamp));
  }
  private capture(phase:CollisionEvent["phase"],pairs:readonly {bodyA:Body;bodyB:Body;collision:{normal:{x:number;y:number}}}[],time:number){
    for(const pair of pairs){
      const a=pair.bodyA,b=pair.bodyB;
      if(a.isStatic&&b.isStatic)continue;
      const normal=pair.collision.normal;
      const va=Body.getVelocity(a),vb=Body.getVelocity(b);
      const impact=Math.abs((va.x-vb.x)*normal.x+(va.y-vb.y)*normal.y)/VELOCITY_SCALE;
      if(this.events.length===MAX_EVENTS)this.events.shift();
      this.events.push({phase,kind:a.isStatic||b.isStatic?"wall":"body",a:a.id,b:b.id,impact,normal:{x:normal.x,y:normal.y},time:time/1000});
    }
  }
  drainCollisions():CollisionEvent[]{return this.events.splice(0);}
  get bodies():BodySnapshot[]{
    return this.dynamic.map(b=>{
      const v=Body.getVelocity(b);
      return {id:b.id,x:b.position.x/SIZE,y:b.position.y/SIZE,vx:v.x/VELOCITY_SCALE,vy:v.y/VELOCITY_SCALE,r:(b.circleRadius??0)/SIZE,angle:b.angle,angularVelocity:Body.getAngularVelocity(b)*60};
    });
  }
  get count(){return this.dynamic.length;}
  private applySettings(settings:GravitySettings){
    this.engine.gravity.x=0;this.engine.gravity.y=settings.gravity;this.engine.gravity.scale=SIZE/1_000_000;
    for(const b of [...this.walls,...this.dynamic]){
      b.restitution=settings.restitution;
      b.friction=settings.friction;
      b.frictionStatic=0;
      if(!b.isStatic)b.frictionAir=1-Math.exp(-settings.drag/60);
    }
  }
  configure(raw:GravitySettings){
    if(this.disposed)return;
    const next={gravity:bound(raw.gravity,-2,3,DEFAULT_GRAVITY.gravity),restitution:bound(raw.restitution,0,1,DEFAULT_GRAVITY.restitution),friction:bound(raw.friction,0,1,DEFAULT_GRAVITY.friction),drag:bound(raw.drag,0,2,DEFAULT_GRAVITY.drag)};
    if(Object.keys(next).every(key=>next[key as keyof GravitySettings]===this.settings[key as keyof GravitySettings]))return;
    this.settings=next;this.applySettings(next);
  }
  private removeOldest(count:number){
    const removed=this.dynamic.splice(0,count);
    if(removed.length)Composite.remove(this.engine.world,removed);
  }
  trim(limit:number){
    const n=Math.floor(bound(limit,1,MAX_BODIES,MAX_BODIES));
    this.removeOldest(Math.max(0,this.dynamic.length-n));
  }
  spawn(x:number,y:number,r:number,vx:number,vy:number,limit:number):SpawnResult{
    if(this.disposed)return null;
    const n=Math.floor(bound(limit,1,MAX_BODIES,MAX_BODIES));
    // Preserve V1's manual spawn behavior (oldest evicted at capacity).
    this.removeOldest(Math.max(0,this.dynamic.length-n+1));
    const radius=bound(r,0.015,0.06,0.03);
    const b=Bodies.circle(bound(x,radius,1-radius,0.5)*SIZE,bound(y,radius,1-radius,0.5)*SIZE,radius*SIZE,{
      label:"gravity:circle",restitution:this.settings.restitution,friction:this.settings.friction,frictionStatic:0,
      frictionAir:1-Math.exp(-this.settings.drag/60),density:0.001,slop:0.05,
    });
    Body.setVelocity(b,{x:bound(vx,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE,y:bound(vy,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE});
    this.dynamic.push(b);Composite.add(this.engine.world,b);return {id:b.id};
  }
  seed(){
    if(this.disposed)return;
    this.removeOldest(this.dynamic.length);Engine.clear(this.engine);
    this.accumulator=0;this.events.length=0;
    for(let i=0;i<8;i++)this.spawn(0.22+(i%4)*0.18,0.2+Math.floor(i/4)*0.16,0.026+(i%3)*0.006,(i%2?1:-1)*0.12,0,MAX_BODIES);
  }
  advance(delta:number,settings:GravitySettings){
    if(this.disposed)return;
    this.configure(settings);
    if(!Number.isFinite(delta)||delta<=0)return;
    this.accumulator+=Math.min(delta,0.05);
    let steps=0;
    while(this.accumulator+1e-10>=FIXED_STEP&&steps<6){
      Engine.update(this.engine,FIXED_STEP*1000);
      this.accumulator=Math.max(0,this.accumulator-FIXED_STEP);steps++;
      for(const b of this.dynamic){
        const v=Body.getVelocity(b),max=MAX_SPEED*VELOCITY_SCALE;
        if(!Number.isFinite(b.position.x)||!Number.isFinite(b.position.y)||!Number.isFinite(v.x)||!Number.isFinite(v.y)){
          Body.setPosition(b,{x:SIZE/2,y:SIZE/2});Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);continue;
        }
        if(Math.abs(v.x)>max||Math.abs(v.y)>max)Body.setVelocity(b,{x:bound(v.x,-max,max),y:bound(v.y,-max,max)});
        // Thick static walls normally resolve contacts; recover only escaped centers
        // after extreme overlap, without overriding normal contact impulses.
        if(b.position.x<0||b.position.x>SIZE||b.position.y<0||b.position.y>SIZE){
          const r=b.circleRadius??15;
          Body.setPosition(b,{x:bound(b.position.x,r,SIZE-r),y:bound(b.position.y,r,SIZE-r)});
          Body.setVelocity(b,{x:0,y:0});
        }
      }
    }
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;Events.off(this.engine,"collisionStart");Events.off(this.engine,"collisionEnd");
    Composite.clear(this.engine.world,false,true);Engine.clear(this.engine);
    this.dynamic.length=0;this.events.length=0;this.accumulator=0;
  }
}
