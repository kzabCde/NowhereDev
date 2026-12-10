import { Bodies, Body, Composite, Engine, Events } from "matter-js";
import { createShape, chooseShape, shapeSettings, DEFAULT_SHAPE, type Shape, type ShapeSettings } from "./shapes";
import { DEFAULT_GRAVITY, DEFAULT_MULTIPLICATION, multiplicationSettings, FIXED_STEP, MAX_BODIES, type GravitySettings, type MultiplicationSettings } from "./model";

// Keep physics in a fixed 1000-unit room; resize only affects the canvas projection.
// Matter velocity is expressed in units per base frame (1/60 s).
const SIZE=1000, VELOCITY_SCALE=SIZE/60, MAX_SPEED=4, WALL=160;
const MAX_EVENTS=512;
// Bound automatic work per fixed step even during a dense collision burst.
const MAX_CHILD_ATTEMPTS_PER_STEP=10, MAX_RULE_EVENTS_PER_STEP=12;
const bound=(v:number,lo:number,hi:number,fallback=0)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:fallback));
export type BodySnapshot={id:number;x:number;y:number;vx:number;vy:number;r:number;angle:number;angularVelocity:number;generation:number;shape:Shape;mass:number;density:number};
export type CollisionEvent={phase:"start"|"end";kind:"wall"|"body";a:number;b:number;impact:number;normal:{x:number;y:number};time:number};
export type SpawnResult={id:number}|null;

export class GravityWorld {
  private readonly engine=Engine.create({enableSleeping:false,positionIterations:8,velocityIterations:6,constraintIterations:2});
  private readonly walls:Body[];
  private readonly dynamic:Body[]=[];
  private settings:GravitySettings={...DEFAULT_GRAVITY};
  private readonly events:CollisionEvent[]=[];
  private readonly stepStarts:CollisionEvent[]=[];
  private readonly ancestry=new Map<number,{generation:number;readyAt:number;shape:Shape;radius:number;density:number;rotation:boolean}>();
  private shapeConfig={...DEFAULT_SHAPE};
  private readonly contacts=new Map<string,Set<string>>();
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
      const partA=pair.bodyA,partB=pair.bodyB,a=partA.parent??partA,b=partB.parent??partB;
      if(a===b||a.isStatic&&b.isStatic)continue;
      const key=Math.min(a.id,b.id)+":"+Math.max(a.id,b.id),partKey=Math.min(partA.id,partB.id)+":"+Math.max(partA.id,partB.id);
      let active=this.contacts.get(key);
      if(phase==="start"){
        if(!active){active=new Set();this.contacts.set(key,active);}
        const had=active.size>0;active.add(partKey);if(had)continue;
      }else{
        if(!active?.delete(partKey))continue;
        if(active.size)continue;this.contacts.delete(key);
      }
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
      const v=Body.getVelocity(b),meta=this.ancestry.get(b.id)!;
      return {id:b.id,x:b.position.x/SIZE,y:b.position.y/SIZE,vx:v.x/VELOCITY_SCALE,vy:v.y/VELOCITY_SCALE,r:meta.radius,angle:b.angle,angularVelocity:Body.getAngularVelocity(b)*60,generation:meta.generation,shape:meta.shape,mass:b.mass,density:meta.density};
    });
  }
  configureShape(raw:Partial<ShapeSettings>){if(!this.disposed)this.shapeConfig=shapeSettings(raw);}
  private radiusOf(b:Body){return this.ancestry.get(b.id)?.radius??0.03;}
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
    for(const b of removed){this.ancestry.delete(b.id);for(const key of this.contacts.keys())if(key.split(":").includes(String(b.id)))this.contacts.delete(key);}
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
    const radius=this.shapeConfig.randomSize?r*(0.5+this.random()*0.5):r;
    return this.addBody(x,y,radius,vx,vy,0,0,chooseShape(this.shapeConfig.shape,this.random),this.shapeConfig.density,this.shapeConfig.rotation,this.shapeConfig.spin);
  }
  private addBody(x:number,y:number,r:number,vx:number,vy:number,generation:number,readyAt:number,shape:Shape,density:number,rotation:boolean,spin:number):SpawnResult{
    const radius=bound(r,0.015,0.06,0.03);
    const b=createShape(shape,bound(x,radius,1-radius,0.5)*SIZE,bound(y,radius,1-radius,0.5)*SIZE,radius*SIZE,{
      label:"gravity:"+shape,restitution:this.settings.restitution,friction:this.settings.friction,frictionStatic:0,
      frictionAir:1-Math.exp(-this.settings.drag/60),density:0.001*density,slop:0.05,
    });
    if(!rotation)Body.setInertia(b,Infinity);
    Body.setAngularVelocity(b,rotation?spin/60:0);
    Body.setVelocity(b,{x:bound(vx,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE,y:bound(vy,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE});
    this.dynamic.push(b);this.ancestry.set(b.id,{generation,readyAt,shape,radius,density,rotation});Composite.add(this.engine.world,b);return {id:b.id};
  }
  seed(){
    if(this.disposed)return;
    this.removeOldest(this.dynamic.length);Engine.clear(this.engine);
    this.accumulator=0;this.events.length=0;this.stepStarts.length=0;this.autoSpawned=0;this.ancestry.clear();this.contacts.clear();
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
        const angular=Body.getAngularVelocity(b);if(!Number.isFinite(angular)||Math.abs(angular)>0.5)Body.setAngularVelocity(b,bound(angular,-0.5,0.5));
        if(!Number.isFinite(b.position.x)||!Number.isFinite(b.position.y)||!Number.isFinite(v.x)||!Number.isFinite(v.y)){
          Body.setPosition(b,{x:SIZE/2,y:SIZE/2});Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);continue;
        }
        if(Math.abs(v.x)>max||Math.abs(v.y)>max)Body.setVelocity(b,{x:bound(v.x,-max,max),y:bound(v.y,-max,max)});
        // Thick static walls normally resolve contacts; recover only escaped centers
        // after extreme overlap, without overriding normal contact impulses.
        if(b.position.x<0||b.position.x>SIZE||b.position.y<0||b.position.y>SIZE){
          const r=this.radiusOf(b)*SIZE;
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
    const meta=this.ancestry.get(parent.id)!;
    const radius=bound(meta.radius*rule.childScale,0.015,0.06,0.03);
    const shape=this.shapeConfig.inheritance==="parent"?meta.shape:chooseShape(this.shapeConfig.inheritance==="random"?"random":this.shapeConfig.shape,this.random);
    const px=parent.position.x/SIZE,py=parent.position.y/SIZE,pr=meta.radius;
    const velocity=Body.getVelocity(parent);
    const phase=this.random()*Math.PI*2;
    // A bounded local search avoids creating intersecting children or pushing them into walls.
    for(let ring=0;ring<2;ring++)for(let i=0;i<8;i++){
      const angle=phase+i*Math.PI/4+ring*Math.PI/8,dx=Math.cos(angle),dy=Math.sin(angle);
      const distance=pr+radius+0.004+ring*(radius*2+0.004),x=px+dx*distance,y=py+dy*distance;
      if(x<radius||x>1-radius||y<radius||y>1-radius)continue;
      if(this.dynamic.some(b=>Math.hypot(x-b.position.x/SIZE,y-b.position.y/SIZE)<radius+this.radiusOf(b)+0.002))continue;
      // Child inherits part of the post-collision parent velocity and an outward component.
      return this.addBody(x,y,radius,(velocity.x/VELOCITY_SCALE*0.5+dx*0.6)*rule.childSpeed,(velocity.y/VELOCITY_SCALE*0.5+dy*0.6)*rule.childSpeed,generation,time+rule.cooldown,shape,meta.density,meta.rotation,this.shapeConfig.spin);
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
