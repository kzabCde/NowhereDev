export const SHAPES=["sphere","ring","spiral","grid","torus","cube","helix","galaxy","cylinder","cone"] as const;
export type Shape=typeof SHAPES[number];
export type Dimension="2d"|"3d";
export type Point3={x:number;y:number;z:number};
const TAU=Math.PI*2,GOLDEN=2.399963229728653;
export function targetPoint3D(shape:Shape,i:number,count:number,dimension:Dimension="3d"):Point3{
  const t=(i+0.5)/count,a=i*GOLDEN,h=1-2*t,u=(i*0.618033988749895)%1,v=(i*0.754877666246693)%1;
  let x=0,y=0,z=0;
  switch(shape){
    case "sphere":{const r=0.4*Math.sqrt(Math.max(0,1-h*h));x=r*Math.cos(a);y=0.4*h;z=r*Math.sin(a);break;}
    case "ring":x=0.36*Math.cos(t*TAU);y=0.36*Math.sin(t*TAU);break;
    case "spiral":{const r=0.4*Math.sqrt(t);x=r*Math.cos(t*TAU*4);y=r*Math.sin(t*TAU*4);break;}
    case "grid":{const cols=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/cols);x=((i%cols+0.5)/cols-0.5)*0.72;y=((Math.floor(i/cols)+0.5)/rows-0.5)*0.72;break;}
    case "torus":{const b=TAU*v,r=0.27+0.12*Math.cos(b);x=r*Math.cos(a);y=0.12*Math.sin(b);z=r*Math.sin(a);break;}
    case "cube":{const p=(u-0.5)*0.62,q=(v-0.5)*0.62;switch(i%6){case 0:x=0.31;y=p;z=q;break;case 1:x=-0.31;y=p;z=q;break;case 2:x=p;y=0.31;z=q;break;case 3:x=p;y=-0.31;z=q;break;case 4:x=p;y=q;z=0.31;break;default:x=p;y=q;z=-0.31;}break;}
    case "helix":{const b=t*TAU*4+(i%2)*Math.PI;x=0.19*Math.cos(b);z=0.19*Math.sin(b);y=0.38*h;break;}
    case "galaxy":{const r=0.39*Math.sqrt(t),b=t*TAU*1.8+(i%3)*TAU/3+(v-0.5)*0.4;x=r*Math.cos(b);z=r*Math.sin(b);y=(u-0.5)*0.08*(1-t);break;}
    case "cylinder":x=0.26*Math.cos(a);z=0.26*Math.sin(a);y=0.36*h;break;
    case "cone":{const r=0.34*t;x=r*Math.cos(a);z=r*Math.sin(a);y=0.36*h;break;}
  }
  // Legacy XY formations retain their original distribution; new volumetric shapes
  // flatten onto the XY plane, with a more readable top view for the galaxy.
  if(dimension==="2d"){if(shape==="galaxy")y=z;z=0;}
  return {x:0.5+x,y:0.5+y,z:0.5+z};
}
export function rotatedTarget(x:number,y:number,z:number,angle:number,dimension:Dimension):Point3{
  const c=Math.cos(angle),s=Math.sin(angle);
  return dimension==="3d"?{x:0.5+x*c+z*s,y:0.5+y,z:0.5-x*s+z*c}:{x:0.5+x*c-y*s,y:0.5+x*s+y*c,z:0.5};
}
