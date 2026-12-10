import { Bodies, Body, Composite, Engine, Events } from "matter-js";
import { DEFAULT_GRAVITY, DEFAULT_MULTIPLICATION, multiplicationSettings, FIXED_STEP, MAX_BODIES, type GravitySettings, type MultiplicationSettings } from "./model";

// Keep physics in a fixed 1000-unit room; resize only affects the canvas projection.
// Matter velocity is expressed in units per base frame (1/60 s).
const SIZE=1000, VELOCITY_SCALE=SIZE/60, MAX_SPEED=4, WALL=160;
const MAX_EVENTS=512;
// Bound automatic work per fixed step even during a dense collision burst.
const MAX_CHILD_ATTEMPTS_PER_STEP=10, MAX_RULE_EVENTS_PER_STEP=12;
const bound=(v:number,lo:number,hi:number,fallback=0)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:fallback));
export type BodySnapshot={id:number;x:number;y:number;vx:number;vy:number;r:number;angle:number;angularVelocity:number;generation:number};
export type CollisionEvent={phase:"start"|"end";kind:"wall"|"body";a:number;b:number;impact:number;normal:{x:number;y:number};time:number};
export type SpawnResult={id:number}|null;

export class GravityWorld {
  private readonly engine=Engine.create({enableSleeping:false,positionIterations:8,velocityIterations:6,constraintIterations:2});
  private readonly walls:Body[];
  private readonly dynamic:Body[]=[];
  private settings:GravitySettings={...DEFAULT_GRAVITY};
  private readonly events:CollisionEvent[]=[];
  private readonly stepStarts:CollisionEvent[]=[];
  private readonly ancestry=new Map<number,{generation:number;readyAt:number}>();
  private multiplication={...DEFAULT_MULTIPLICATION};
  private autoSpawned=0;
  private accumulator=0;
  private disposed=false;

  constructor(private readonly random:()=>number=Math.random){
    this.walls=[
      Bodies.rectangle(-WALL/2,SIZE/2,WALL,SIZE+WALL*2,{isStatic:true,label:"wall:left"}),
      Bodies.rectangle(SIZE+WALL/2,SIZE/2,WALL,SIZE+WALL*2,{isStatic:true,label:"wall:right"}),
      Bodies.rectangle(SIZE/2,-WALL/2,SIZE,WALL,{isStatic:true,label:"wall:top"}),
      Bodies.rectangle(SIZE/2,SIZE+WALL/2,SIZE,WALL,{isStatic:true,label:"wall:bottom"}),
    ];
    Composite.add(this.engine.world,this.walls);
    this.applySettings(this.settings);
    // Capture contact transitions only, not every frame of a persistent overlap.
    // Keep an external bounded event queue and a separate per-step rule queue.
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
      const contact:CollisionEvent={phase,kind:a.isStatic||b.isStatic?"wall":"body",a:a.id,b:b.id,impact,normal:{x:normal.x,y:normal.y},time:time/1000};
      this.events.push(contact);
      if(phase==="start"&&this.multiplication.enabled&&this.stepStarts.length<MAX_EVENTS)this.stepStarts.push(contact);
    }
  }
  drainCollisions():CollisionEvent[]{return this.events.splice(0);}
  get bodies():BodySnapshot[]{
    return this.dynamic.map(b=>{
      const v=Body.getVelocity(b);
      return {id:b.id,x:b.position.x/SIZE,y:b.position.y/SIZE,vx:v.x/VELOCITY_SCALE,vy:v.y/VELOCITY_SCALE,r:(b.circleRadius??0)/SIZE,angle:b.angle,angularVelocity:Body.getAngularVelocity(b)*60,generation:this.ancestry.get(b.id)?.generation??0};
    });
  }
  get count(){return this.dynamic.length;}
  get spawnedCount(){return this.autoSpawned;}
  configureMultiplication(raw:Partial<MultiplicationSettings>){
    if(this.disposed)return;
    const next=multiplicationSettings(raw);
    if(next.enabled!==this.multiplication.enabled){this.stepStarts.length=0;for(const meta of this.ancestry.values())meta.readyAt=0;}
    this.multiplication=next;
    this.trim(next.limit);
  }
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
    for(const b of removed)this.ancestry.delete(b.id);
    if(removed.length)Composite.remove(this.engine.world,removed);
  }
  trim(limit:number){
    const n=Math.floor(bound(limit,1,MAX_BODIES,MAX_BODIES));
    this.removeOldest(Math.max(0,this.dynamic.length-n));
  }
  spawn(x:number,y:number,r:number,vx:number,vy:number,limit:number):SpawnResult{
    if(this.disposed)return null;
    const n=Math.floor(bound(limit,1,MAX_BODIES,MAX_BODIES));
    // Classic mode preserves manual eviction; multiply mode never replaces a body at capacity.
    const capacity=this.multiplication.enabled?Math.min(n,this.multiplication.limit):n;
    if(this.multiplication.enabled&&this.dynamic.length>=capacity)return null;
    this.removeOldest(Math.max(0,this.dynamic.length-capacity+1));
    return this.addBody(x,y,r,vx,vy,0,0);
  }
  private addBody(x:number,y:number,r:number,vx:number,vy:number,generation:number,readyAt:number):SpawnResult{
    const radius=bound(r,0.015,0.06,0.03);
    const b=Bodies.circle(bound(x,radius,1-radius,0.5)*SIZE,bound(y,radius,1-radius,0.5)*SIZE,radius*SIZE,{
      label:"gravity:circle",restitution:this.settings.restitution,friction:this.settings.friction,frictionStatic:0,
      frictionAir:1-Math.exp(-this.settings.drag/60),density:0.001,slop:0.05,
    });
    Body.setVelocity(b,{x:bound(vx,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE,y:bound(vy,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE});
    this.dynamic.push(b);this.ancestry.set(b.id,{generation,readyAt});Composite.add(this.engine.world,b);return {id:b.id};
  }
  seed(){
    if(this.disposed)return;
    this.removeOldest(this.dynamic.length);Engine.clear(this.engine);
    this.accumulator=0;this.events.length=0;this.stepStarts.length=0;this.autoSpawned=0;this.ancestry.clear();
    for(let i=0;i<8;i++)this.spawn(0.22+(i%4)*0.18,0.2+Math.floor(i/4)*0.16,0.026+(i%3)*0.006,(i%2?1:-1)*0.12,0,MAX_BODIES);
  }
  advance(delta:number,settings:GravitySettings){
    if(this.disposed)return;
    this.configure(settings);
    if(!Number.isFinite(delta)||delta<=0)return;
    this.accumulator+=Math.min(delta,0.05);
    let steps=0;
    while(this.accumulator+1e-10>=FIXED_STEP&&steps<6){
      this.stepStarts.length=0;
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
      this.multiplyContacts();
    }
  }
  private multiplyContacts(){
    const rule=this.multiplication;
    if(!rule.enabled||rule.chance<=0||rule.generationLimit===0||this.dynamic.length>=rule.limit)return;
    let attempts=0,eligible=0;
    const seen=new Set<string>();
    const bodies=new Map(this.dynamic.map(b=>[b.id,b]));
    for(const event of this.stepStarts){
      if(attempts>=MAX_CHILD_ATTEMPTS_PER_STEP||eligible>=MAX_RULE_EVENTS_PER_STEP||this.dynamic.length>=rule.limit)break;
      if((rule.trigger!=="both"&&rule.trigger!==event.kind)||event.impact<rule.minimumImpact)continue;
      const key=Math.min(event.a,event.b)+":"+Math.max(event.a,event.b);
      if(seen.has(key))continue;
      seen.add(key);
      const participants=[bodies.get(event.a),bodies.get(event.b)].filter((b):b is Body=>!!b);
      // One chance and one batch per contact pair, not one batch per participant.
      // Both participants share the cooldown; choose an eligible lower-generation parent.
      if(!participants.length||participants.some(b=>(this.ancestry.get(b.id)?.readyAt??0)>event.time+1e-9))continue;
      const parent=participants.filter(b=>(this.ancestry.get(b.id)?.generation??0)<rule.generationLimit)
        .sort((a,b)=>(this.ancestry.get(a.id)?.generation??0)-(this.ancestry.get(b.id)?.generation??0)||a.id-b.id)[0];
      if(!parent)continue;
      eligible++;
      for(const b of participants){const meta=this.ancestry.get(b.id);if(meta)meta.readyAt=event.time+rule.cooldown;}
      if(rule.chance<100&&this.random()>=rule.chance/100)continue;
      const generation=(this.ancestry.get(parent.id)?.generation??0)+1;
      for(let i=0;i<rule.amount&&attempts<MAX_CHILD_ATTEMPTS_PER_STEP&&this.dynamic.length<rule.limit;i++){
        attempts++;
        const child=this.spawnChild(parent,generation,event.time,rule);
        if(child)this.autoSpawned++;
      }
    }
    this.stepStarts.length=0;
  }
  private spawnChild(parent:Body,generation:number,time:number,rule:MultiplicationSettings){
    const radius=bound((parent.circleRadius??30)/SIZE*rule.childScale,0.015,0.06,0.03);
    const px=parent.position.x/SIZE,py=parent.position.y/SIZE,pr=(parent.circleRadius??30)/SIZE;
    const velocity=Body.getVelocity(parent);
    const phase=this.random()*Math.PI*2;
    // A bounded local search avoids creating intersecting children or pushing them into walls.
    for(let ring=0;ring<2;ring++)for(let i=0;i<8;i++){
      const angle=phase+i*Math.PI/4+ring*Math.PI/8,dx=Math.cos(angle),dy=Math.sin(angle);
      const distance=pr+radius+0.004+ring*(radius*2+0.004),x=px+dx*distance,y=py+dy*distance;
      if(x<radius||x>1-radius||y<radius||y>1-radius)continue;
      if(this.dynamic.some(b=>Math.hypot(x-b.position.x/SIZE,y-b.position.y/SIZE)<radius+(b.circleRadius??30)/SIZE+0.002))continue;
      // Child inherits part of the post-collision parent velocity and an outward component.
      return this.addBody(x,y,radius,(velocity.x/VELOCITY_SCALE*0.5+dx*0.6)*rule.childSpeed,(velocity.y/VELOCITY_SCALE*0.5+dy*0.6)*rule.childSpeed,generation,time+rule.cooldown);
    }
    return null;
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;Events.off(this.engine,"collisionStart");Events.off(this.engine,"collisionEnd");
    Composite.clear(this.engine.world,false,true);Engine.clear(this.engine);
    this.dynamic.length=0;this.events.length=0;this.stepStarts.length=0;this.ancestry.clear();this.autoSpawned=0;this.accumulator=0;
  }
}
