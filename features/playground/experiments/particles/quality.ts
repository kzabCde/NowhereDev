// Adapt raster resolution, not physics population or timestep.
export class ParticleQuality {
  private level=0;
  private slow=0;
  private fast=0;
  private previous:unknown;
  update(quality:unknown,dt:number,costMs:number){
    if(quality!==this.previous){this.previous=quality;this.level=0;this.slow=0;this.fast=0;}
    if(quality==="high")return 1;
    if(quality==="balanced")return 0.85;
    if(quality==="low")return 0.65;
    if(!Number.isFinite(dt)||dt<=0||!Number.isFinite(costMs))return this.scale;
    if(dt>=0.035||costMs>=24){
      this.fast=0;if(++this.slow>=12){this.level=Math.min(2,this.level+1);this.slow=0;}
    }else if(dt<=0.022&&costMs<13){
      this.slow=0;if(++this.fast>=90){this.level=Math.max(0,this.level-1);this.fast=0;}
    }else{this.fast=0;this.slow=0;}
    return this.scale;
  }
  private get scale(){return [1,0.8,0.65][this.level];}
}
export function rasterSize(width:number,height:number,scale:number){
  const s=Number.isFinite(scale)?Math.max(0.5,Math.min(1,scale)):1;
  return {width:Math.max(1,Math.floor(width*s)),height:Math.max(1,Math.floor(height*s))};
}
