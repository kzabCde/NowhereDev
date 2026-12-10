import { Bodies, Body, Composite, Engine, Events, Query } from "matter-js";
import { boundaryPoints, gravityVector, insideBoundary, obstacleSpecs, projectInside, wrapPoint, worldSettings, DEFAULT_WORLD, type WorldSettings } from "./world";
import { createShape, chooseShape, shapeSettings, DEFAULT_SHAPE, type Shape, type ShapeSettings, type Point } from "./shapes";
import { DEFAULT_GRAVITY, DEFAULT_MULTIPLICATION, multiplicationSettings, FIXED_STEP, MAX_BODIES, type GravitySettings, type MultiplicationSettings } from "./model";

// Keep physics in a fixed 1000-unit room; resize only affects the canvas projection.
// Matter velocity is expressed in units per base frame (1/60 s).
const SIZE=1000, VELOCITY_SCALE=SIZE/60, MAX_SPEED=4, WALL=160;
const MAX_EVENTS=512;
export const MAX_USER_WALLS=24;
// Bound automatic work per fixed step even during a dense collision burst.
const MAX_CHILD_ATTEMPTS_PER_STEP=10, MAX_RULE_EVENTS_PER_STEP=12;
const bound=(v:number,lo:number,hi:number,fallback=0)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:fallback));
export type BodySnapshot={id:number;x:number;y:number;vx:number;vy:number;r:number;angle:number;angularVelocity:number;generation:number;shape:Shape;mass:number;density:number;frozen:boolean};
export type CollisionEvent={phase:"start"|"end";kind:"wall"|"body";a:number;b:number;impact:number;normal:{x:number;y:number};time:number};
export type SpawnResult={id:number}|null;

export class GravityWorld {
  private readonly engine=Engine.create({enableSleeping:false,positionIterations:8,velocityIterations:6,constraintIterations:2});
  private walls:Body[]=[];
  private obstacles:Body[]=[];
  private userWalls:Body[]=[];
  private held:Body|null=null;
  private frozen=new Set<number>();
  private worldConfig={...DEFAULT_WORLD};
  private boundary:Point[]=boundaryPoints(DEFAULT_WORLD);
  private suppressBirthSteps=0;
  private readonly dynamic:Body[]=[];
  private settings:GravitySettings={...DEFAULT_GRAVITY};
  private readonly events:CollisionEvent[]=[];
  private readonly stepStarts:CollisionEvent[]=[];
  private readonly ancestry=new Map<number,{generation:number;readyAt:number;shape:Shape;radius:number;density:number;rotation:boolean;mass:number}>();
  private shapeConfig={...DEFAULT_SHAPE};
  private readonly contacts=new Map<string,Set<string>>();
  private multiplication={...DEFAULT_MULTIPLICATION};
  private autoSpawned=0;
  private collisionCount=0;
  private simulated=0;
  private fragmentCount=0;
  private fragmentation=false;
  private attraction=0;
  private accumulator=0;
  private disposed=false;

  constructor(private readonly random:()=>number=Math.random){
    this.rebuildStatics();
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
      // Ignore delayed end events from removed bodies and rebuilt statics.
      if(phase==="start"&&(!a.isStatic&&!this.ancestry.has(a.id)||!b.isStatic&&!this.ancestry.has(b.id)))continue;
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
      const contact:CollisionEvent={phase,kind:!this.ancestry.has(a.id)||!this.ancestry.has(b.id)?"wall":"body",a:a.id,b:b.id,impact,normal:{x:normal.x,y:normal.y},time:time/1000};
      this.events.push(contact);
      if(phase==="start")this.collisionCount++;
      if(phase==="start"&&this.suppressBirthSteps===0&&this.multiplication.enabled&&this.stepStarts.length<MAX_EVENTS)this.stepStarts.push(contact);
    }
  }
  drainCollisions():CollisionEvent[]{return this.events.splice(0);}
  get bodies():BodySnapshot[]{
    return this.dynamic.map(b=>{
      const v=Body.getVelocity(b),meta=this.ancestry.get(b.id)!;
      return {id:b.id,x:b.position.x/SIZE,y:b.position.y/SIZE,vx:v.x/VELOCITY_SCALE,vy:v.y/VELOCITY_SCALE,r:meta.radius,angle:b.angle,angularVelocity:Body.getAngularVelocity(b)*60,generation:meta.generation,shape:meta.shape,mass:meta.mass,density:meta.density,frozen:this.frozen.has(b.id)};
    });
  }
  get boundaryOutline():readonly Point[]{return this.boundary;}
  get obstacleOutlines():Point[][]{return [...this.obstacles,...this.userWalls].map(b=>b.vertices.map(v=>({x:v.x/SIZE,y:v.y/SIZE})));}
  configureWorld(raw:Partial<WorldSettings>){
    if(this.disposed)return;
    const next=worldSettings(raw),old=this.worldConfig;
    const rebuild=next.boundary!==old.boundary||next.orientation!==old.orientation&&next.boundary!=="wrap"||next.obstacles!==old.obstacles;
    if(!rebuild&&next.direction===old.direction&&next.wind===old.wind){this.worldConfig=next;return;}
    this.worldConfig=next;
    if(rebuild){
      this.releaseGrab();
      this.boundary=boundaryPoints(next);this.rebuildStatics();
      for(const b of [...this.userWalls])if(!b.vertices.every(v=>insideBoundary({x:v.x/SIZE,y:v.y/SIZE},0,this.boundary)))this.removeWall(b);
      // Reposition only bodies that no longer fit. Retain IDs, velocity and ancestry.
      for(const b of this.dynamic){
        const r=this.radiusOf(b),p={x:b.position.x/SIZE,y:b.position.y/SIZE};
        const q=this.spawnPosition(p,r);
        if(q&&(Math.abs(q.x-p.x)>1e-8||Math.abs(q.y-p.y)>1e-8))Body.setPosition(b,{x:q.x*SIZE,y:q.y*SIZE});
        else if(!q){const fallback=projectInside(p,r,this.boundary);Body.setPosition(b,{x:fallback.x*SIZE,y:fallback.y*SIZE});}
      }
      Engine.clear(this.engine);this.contacts.clear();this.events.length=0;this.stepStarts.length=0;this.suppressBirthSteps=1;
    }
    this.applySettings(this.settings);
  }
  private rebuildStatics(){
    Composite.remove(this.engine.world,[...this.walls,...this.obstacles]);
    const opts={isStatic:true,label:"wall:boundary"};
    // Extrude each inner edge radially outward to form a closed convex wall ring.
    this.walls=this.worldConfig.boundary==="square"&&this.worldConfig.orientation===0?[
      Bodies.rectangle(-WALL/2,SIZE/2,WALL,SIZE+WALL*2,{...opts,label:"wall:left"}),
      Bodies.rectangle(SIZE+WALL/2,SIZE/2,WALL,SIZE+WALL*2,{...opts,label:"wall:right"}),
      Bodies.rectangle(SIZE/2,-WALL/2,SIZE,WALL,{...opts,label:"wall:top"}),
      Bodies.rectangle(SIZE/2,SIZE+WALL/2,SIZE,WALL,{...opts,label:"wall:bottom"}),
    ]:this.boundary.map((a,i)=>{
      const b=this.boundary[(i+1)%this.boundary.length],outer=(p:Point)=>({x:0.5+(p.x-0.5)*1.7,y:0.5+(p.y-0.5)*1.7});
      const vertices=[a,b,outer(b),outer(a)].map(p=>({x:p.x*SIZE,y:p.y*SIZE}));
      // Matter fromVertices centers the polygon at the requested point. Compute its area centroid.
      let twice=0,cx=0,cy=0;
      for(let j=0;j<vertices.length;j++){const p=vertices[j],q=vertices[(j+1)%vertices.length],cross=p.x*q.y-q.x*p.y;twice+=cross;cx+=(p.x+q.x)*cross;cy+=(p.y+q.y)*cross;}
      return Bodies.fromVertices(cx/(3*twice),cy/(3*twice),[vertices],opts);
    });
    this.obstacles=obstacleSpecs(this.worldConfig.obstacles).map(spec=>{
      const radius=spec.circle?spec.width/2:Math.hypot(spec.width,spec.height)/2;
      const p=projectInside(spec,radius+0.005,this.boundary);
      const options={isStatic:true,label:"wall:obstacle"};
      return spec.circle?Bodies.circle(p.x*SIZE,p.y*SIZE,spec.width*SIZE/2,options):Bodies.rectangle(p.x*SIZE,p.y*SIZE,spec.width*SIZE,spec.height*SIZE,{...options,angle:spec.angle});
    });
    Composite.add(this.engine.world,[...this.walls,...this.obstacles]);
  }
  private clearOfObstacles(p:Point,r:number){
    // Conservative circle vs obstacle AABB; avoids initial penetration even for rotated shapes.
    return [...this.obstacles,...this.userWalls].every(b=>{
      const x=bound(p.x,b.bounds.min.x/SIZE,b.bounds.max.x/SIZE),y=bound(p.y,b.bounds.min.y/SIZE,b.bounds.max.y/SIZE);
      return Math.hypot(p.x-x,p.y-y)>=r+0.002;
    });
  }
  private spawnPosition(p:Point,r:number):Point|null{
    const q=projectInside(p,r,this.boundary);
    if(this.clearOfObstacles(q,r))return q;
    for(let ring=1;ring<=6;ring++)for(let i=0;i<12;i++){
      const a=i*Math.PI/6,d=ring*0.045,candidate=projectInside({x:q.x+Math.cos(a)*d,y:q.y+Math.sin(a)*d},r,this.boundary);
      if(this.clearOfObstacles(candidate,r))return candidate;
    }
    return null;
  }
  configureShape(raw:Partial<ShapeSettings>){if(!this.disposed)this.shapeConfig=shapeSettings(raw);}
  private radiusOf(b:Body){return this.ancestry.get(b.id)?.radius??0.03;}
  get count(){return this.dynamic.length;}
  get spawnedCount(){return this.autoSpawned;}
  get stats(){return {elapsed:this.simulated,collisions:this.collisionCount,spawned:this.autoSpawned,fragments:this.fragmentCount,walls:this.customWallCount};}
  configureMode(attraction:number,fragmentation:boolean){if(this.disposed)return;this.attraction=bound(attraction,0,3);this.fragmentation=fragmentation===true;}
  configureMultiplication(raw:Partial<MultiplicationSettings>){
    if(this.disposed)return;
    const next=multiplicationSettings(raw);
    if(next.enabled!==this.multiplication.enabled){this.stepStarts.length=0;for(const meta of this.ancestry.values())meta.readyAt=0;}
    this.multiplication=next;
    this.trim(next.limit);
  }
  private applySettings(settings:GravitySettings){
    const g=gravityVector(settings.gravity,this.worldConfig);this.engine.gravity.x=g.x;this.engine.gravity.y=g.y;this.engine.gravity.scale=SIZE/1_000_000;
    for(const b of [...this.walls,...this.obstacles,...this.userWalls,...this.dynamic]){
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
    for(const b of removed){if(this.held===b)this.releaseGrab();this.frozen.delete(b.id);this.ancestry.delete(b.id);for(const key of this.contacts.keys())if(key.split(":").includes(String(b.id)))this.contacts.delete(key);}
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
    const radius=bound(this.shapeConfig.randomSize?r*(0.5+this.random()*0.5):r,0.015,0.06,0.03);
    const p=this.spawnPosition({x,y},radius);if(!p)return null;
    this.removeOldest(Math.max(0,this.dynamic.length-capacity+1));
    return this.addBody(p.x,p.y,radius,vx,vy,0,0,chooseShape(this.shapeConfig.shape,this.random),this.shapeConfig.density,this.shapeConfig.rotation,this.shapeConfig.spin);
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
    this.dynamic.push(b);this.ancestry.set(b.id,{generation,readyAt,shape,radius,density,rotation,mass:b.mass});Composite.add(this.engine.world,b);return {id:b.id};
  }
  seed(radius?:number){
    if(this.disposed)return;
    this.releaseGrab();this.removeOldest(this.dynamic.length);for(const b of [...this.userWalls])this.removeWall(b);this.frozen.clear();Engine.clear(this.engine);
    this.accumulator=0;this.events.length=0;this.stepStarts.length=0;this.autoSpawned=0;this.collisionCount=0;this.simulated=0;this.fragmentCount=0;this.ancestry.clear();this.contacts.clear();this.suppressBirthSteps=0;
    for(let i=0;i<8;i++)this.spawn(0.22+(i%4)*0.18,0.2+Math.floor(i/4)*0.16,radius??(0.026+(i%3)*0.006),(i%2?1:-1)*0.12,0,MAX_BODIES);
  }
  advance(delta:number,settings:GravitySettings){
    if(this.disposed)return;
    this.configure(settings);
    if(!Number.isFinite(delta)||delta<=0)return;
    this.accumulator+=Math.min(delta,0.05);
    let steps=0;
    while(this.accumulator+1e-10>=FIXED_STEP&&steps<6){
      this.stepStarts.length=0;
      if(this.attraction>0){
        for(const b of this.dynamic){
          if(b.isStatic)continue;
          const dx=0.5-b.position.x/SIZE,dy=0.5-b.position.y/SIZE,d=Math.hypot(dx,dy);
          if(d<1e-6)continue;
          const a=this.attraction*Math.min(1,d/0.15)*FIXED_STEP*VELOCITY_SCALE;
          const v=Body.getVelocity(b);Body.setVelocity(b,{x:v.x+dx/d*a,y:v.y+dy/d*a});
        }
      }
      Engine.update(this.engine,FIXED_STEP*1000);this.simulated+=FIXED_STEP;
      this.accumulator=Math.max(0,this.accumulator-FIXED_STEP);steps++;
      for(const b of this.dynamic){
        if(b.isStatic)continue;
        const v=Body.getVelocity(b),max=MAX_SPEED*VELOCITY_SCALE;
        const angular=Body.getAngularVelocity(b);if(!Number.isFinite(angular)||Math.abs(angular)>0.5)Body.setAngularVelocity(b,bound(angular,-0.5,0.5));
        if(!Number.isFinite(b.position.x)||!Number.isFinite(b.position.y)||!Number.isFinite(v.x)||!Number.isFinite(v.y)){
          Body.setPosition(b,{x:SIZE/2,y:SIZE/2});Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);continue;
        }
        if(Math.abs(v.x)>max||Math.abs(v.y)>max)Body.setVelocity(b,{x:bound(v.x,-max,max),y:bound(v.y,-max,max)});
        // Thick static walls normally resolve contacts; recover only escaped centers
        // after extreme overlap, without overriding normal contact impulses.
        const p={x:b.position.x/SIZE,y:b.position.y/SIZE};
        if(this.worldConfig.boundary==="wrap"){
          if(p.x<0||p.x>=1||p.y<0||p.y>=1){const q=wrapPoint(p);Body.setPosition(b,{x:q.x*SIZE,y:q.y*SIZE});}
        }else if(!insideBoundary(p,0,this.boundary)){
          const q=projectInside(p,this.radiusOf(b),this.boundary);
          Body.setPosition(b,{x:q.x*SIZE,y:q.y*SIZE});Body.setVelocity(b,{x:0,y:0});
        }
      }
      this.multiplyContacts();
      if(this.suppressBirthSteps>0)this.suppressBirthSteps--;
    }
  }
  private hit(p:Point):Body|undefined{
    if(this.disposed||!Number.isFinite(p.x)||!Number.isFinite(p.y))return undefined;
    const hits=Query.point(this.dynamic,{x:p.x*SIZE,y:p.y*SIZE});return hits[hits.length-1];
  }
  private restoreDynamic(b:Body){
    Body.setStatic(b,false);
    const meta=this.ancestry.get(b.id);
    if(meta&&!meta.rotation)Body.setInertia(b,Infinity);
    Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);
    this.applySettings(this.settings);
  }
  beginGrab(p:Point){
    this.releaseGrab();const b=this.hit(p);
    if(!b||this.frozen.has(b.id))return false;
    this.held=b;Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);Body.setStatic(b,true);return true;
  }
  moveGrab(p:Point){
    if(!this.held)return;
    const q=this.spawnPosition(p,this.radiusOf(this.held));
    if(q){Body.setPosition(this.held,{x:q.x*SIZE,y:q.y*SIZE});Body.setVelocity(this.held,{x:0,y:0});}
  }
  releaseGrab(){
    const b=this.held;this.held=null;if(b)this.restoreDynamic(b);
  }
  launchAt(p:Point,velocity:Point,strength:number){
    const b=this.hit(p);if(!b||b.isStatic)return false;
    Body.setVelocity(b,{x:bound(velocity.x*strength,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE,y:bound(velocity.y*strength,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE});return true;
  }
  toggleFreeze(p:Point){
    const b=this.hit(p);if(!b||b===this.held)return false;
    if(this.frozen.delete(b.id))this.restoreDynamic(b);
    else{Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0);Body.setStatic(b,true);this.frozen.add(b.id);}
    return true;
  }
  applyToolImpulse(p:Point,mode:"attract"|"repel"|"wind",radius:number,strength:number,delta:number,vector:Point={x:1,y:0}){
    const r=bound(radius,0.05,0.5,0.2),dt=bound(delta,0,0.05),s=bound(strength,0.2,3,1);
    if(this.disposed||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
    const vx=Number.isFinite(vector.x)?vector.x:1,vy=Number.isFinite(vector.y)?vector.y:0;
    const length=Math.hypot(vx,vy)||1;
    for(const b of this.dynamic){
      if(b.isStatic)continue;
      const dx=p.x-b.position.x/SIZE,dy=p.y-b.position.y/SIZE,d=Math.hypot(dx,dy);
      if(d>=r||d<1e-8&&mode!=="wind")continue;
      const scale=s*dt*8*(1-d/r),sign=mode==="repel"?-1:1;
      const ax=mode==="wind"?vx/length:sign*dx/d,ay=mode==="wind"?vy/length:sign*dy/d;
      const v=Body.getVelocity(b);
      Body.setVelocity(b,{x:bound(v.x/VELOCITY_SCALE+ax*scale,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE,y:bound(v.y/VELOCITY_SCALE+ay*scale,-MAX_SPEED,MAX_SPEED)*VELOCITY_SCALE});
    }
  }
  private removeWall(b:Body){
    const i=this.userWalls.indexOf(b);if(i<0)return;
    this.userWalls.splice(i,1);Composite.remove(this.engine.world,b);
    for(const key of this.contacts.keys())if(key.split(":").includes(String(b.id)))this.contacts.delete(key);
  }
  eraseAt(p:Point){
    if(this.disposed||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
    const b=this.hit(p);
    if(b){
      if(this.held===b)this.releaseGrab();
      this.dynamic.splice(this.dynamic.indexOf(b),1);this.frozen.delete(b.id);this.ancestry.delete(b.id);Composite.remove(this.engine.world,b);
      for(const key of this.contacts.keys())if(key.split(":").includes(String(b.id)))this.contacts.delete(key);
      return true;
    }
    const hits=Query.point(this.userWalls,{x:p.x*SIZE,y:p.y*SIZE}),wall=hits[hits.length-1];
    if(wall){this.removeWall(wall);return true;}return false;
  }
  get customWallCount(){return this.userWalls.length;}
  addWall(a:Point,b:Point,thickness:number){
    if(this.disposed||this.userWalls.length>=MAX_USER_WALLS||![a.x,a.y,b.x,b.y].every(Number.isFinite))return false;
    const length=Math.hypot(b.x-a.x,b.y-a.y),t=bound(thickness,0.01,0.05,0.02);
    if(length<0.035||length>1.5||!insideBoundary(a,t/2,this.boundary)||!insideBoundary(b,t/2,this.boundary))return false;
    const body=Bodies.rectangle((a.x+b.x)*SIZE/2,(a.y+b.y)*SIZE/2,length*SIZE,t*SIZE,{isStatic:true,label:"wall:user",angle:Math.atan2(b.y-a.y,b.x-a.x),restitution:this.settings.restitution,friction:this.settings.friction,frictionStatic:0});
    if(Query.collides(body,[...this.dynamic,...this.obstacles,...this.userWalls,...this.walls]).length)return false;
    this.userWalls.push(body);Composite.add(this.engine.world,body);return true;
  }
  private multiplyContacts(){
    const rule=this.multiplication;
    if(!this.stepStarts.length||!rule.enabled||rule.chance<=0||rule.generationLimit===0||this.dynamic.length>=rule.limit)return;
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
      if(!participants.length||participants.some(b=>!this.ancestry.has(b.id)||b.isStatic||(this.ancestry.get(b.id)?.readyAt??0)>event.time+1e-9))continue;
      const parent=participants.filter(b=>this.ancestry.has(b.id)&&(this.ancestry.get(b.id)?.generation??0)<rule.generationLimit)
        .sort((a,b)=>(this.ancestry.get(a.id)?.generation??0)-(this.ancestry.get(b.id)?.generation??0)||a.id-b.id)[0];
      if(!parent)continue;
      eligible++;
      for(const b of participants){const meta=this.ancestry.get(b.id);if(meta)meta.readyAt=event.time+rule.cooldown;}
      if(rule.chance<100&&this.random()>=rule.chance/100)continue;
      const generation=(this.ancestry.get(parent.id)?.generation??0)+1;
      if(this.fragmentation){
        const budget=Math.min(rule.amount,MAX_CHILD_ATTEMPTS_PER_STEP-attempts,rule.limit-this.dynamic.length+1);
        attempts+=Math.max(0,budget);
        this.fragment(parent,generation,event.time,rule,budget);
        continue;
      }
      for(let i=0;i<rule.amount&&attempts<MAX_CHILD_ATTEMPTS_PER_STEP&&this.dynamic.length<rule.limit;i++){
        attempts++;
        const child=this.spawnChild(parent,generation,event.time,rule);
        if(child)this.autoSpawned++;
      }
    }
    this.stepStarts.length=0;
  }
  private fragment(parent:Body,generation:number,time:number,rule:MultiplicationSettings,amount:number){
    const meta=this.ancestry.get(parent.id);
    if(!meta||amount<2||meta.radius<=0.0150001)return;
    const radius=Math.max(0.015,Math.min(meta.radius*rule.childScale,meta.radius/Math.sqrt(amount)));
    if(radius>=meta.radius-1e-6)return;
    const center={x:parent.position.x/SIZE,y:parent.position.y/SIZE},velocity=Body.getVelocity(parent),phase=this.random()*Math.PI*2;
    const chosen:{p:Point;dx:number;dy:number}[]=[];
    for(let ring=0;ring<3&&chosen.length<amount;ring++)for(let i=0;i<12&&chosen.length<amount;i++){
      const angle=phase+i*Math.PI/6+ring*Math.PI/12,dx=Math.cos(angle),dy=Math.sin(angle),distance=meta.radius+radius+0.004+ring*radius*2;
      const p={x:center.x+dx*distance,y:center.y+dy*distance};
      if(!insideBoundary(p,radius,this.boundary)||!this.clearOfObstacles(p,radius))continue;
      if(this.dynamic.some(b=>b!==parent&&Math.hypot(p.x-b.position.x/SIZE,p.y-b.position.y/SIZE)<radius+this.radiusOf(b)+0.002))continue;
      if(chosen.some(c=>Math.hypot(p.x-c.p.x,p.y-c.p.y)<radius*2+0.002))continue;
      chosen.push({p,dx,dy});
    }
    if(chosen.length<amount)return; // Transactional placement: no partial split or lost parent.
    this.dynamic.splice(this.dynamic.indexOf(parent),1);this.ancestry.delete(parent.id);Composite.remove(this.engine.world,parent);
    for(const key of this.contacts.keys())if(key.split(":").includes(String(parent.id)))this.contacts.delete(key);
    for(const {p,dx,dy} of chosen){
      const shape=this.shapeConfig.inheritance==="parent"?meta.shape:chooseShape(this.shapeConfig.inheritance==="random"?"random":this.shapeConfig.shape,this.random);
      this.addBody(p.x,p.y,radius,(velocity.x/VELOCITY_SCALE*0.5+dx*0.6)*rule.childSpeed,(velocity.y/VELOCITY_SCALE*0.5+dy*0.6)*rule.childSpeed,generation,time+rule.cooldown,shape,meta.density,meta.rotation,this.shapeConfig.spin);
    }
    this.autoSpawned+=chosen.length;this.fragmentCount++;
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
      if(!insideBoundary({x,y},radius,this.boundary)||!this.clearOfObstacles({x,y},radius))continue;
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
    this.dynamic.length=0;this.events.length=0;this.stepStarts.length=0;this.ancestry.clear();this.contacts.clear();this.walls=[];this.obstacles=[];this.userWalls=[];this.held=null;this.frozen.clear();this.autoSpawned=0;this.collisionCount=0;this.simulated=0;this.fragmentCount=0;this.accumulator=0;
  }
}
