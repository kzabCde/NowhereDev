import type { Parameter } from "../../core/parameters";
const option=(value:string,en:string,th:string)=>({value,label:{en,th}});
export const neuralSchema:readonly Parameter[]=[
  {id:"dataset",kind:"select",label:{en:"Dataset",th:"ชุดข้อมูล"},initial:"xor",options:[option("xor","XOR","XOR"),option("linear","Linear","เชิงเส้น"),option("circle","Concentric circles","วงกลมซ้อน"),option("spiral","Two spirals","เกลียวคู่")]},
  {id:"activation",kind:"select",label:{en:"Hidden activation",th:"ฟังก์ชันกระตุ้น"},initial:"tanh",options:[option("tanh","Tanh","Tanh"),option("relu","ReLU","ReLU"),option("sigmoid","Sigmoid","Sigmoid")]},
  {id:"hidden",kind:"range",label:{en:"Hidden neurons",th:"นิวรอนชั้นซ่อน"},min:2,max:16,step:1,initial:8},
  {id:"samples",kind:"range",label:{en:"Training samples",th:"จำนวนตัวอย่างฝึก"},min:64,max:256,step:32,initial:160},
  {id:"noise",kind:"range",label:{en:"Input noise",th:"สัญญาณรบกวนข้อมูล"},min:0,max:0.3,step:0.025,initial:0.05},
  {id:"seed",kind:"range",label:{en:"Random seed",th:"ค่าเริ่มต้นสุ่ม"},min:1,max:999,step:1,initial:42},
  {id:"rate",kind:"range",label:{en:"Learning rate",th:"อัตราการเรียนรู้"},min:0.01,max:1,step:0.01,initial:0.3},
  {id:"steps",kind:"range",label:{en:"Epochs per frame",th:"จำนวนรอบฝึกต่อเฟรม"},min:1,max:8,step:1,initial:4},
  {id:"boundary",kind:"toggle",label:{en:"Decision boundary",th:"เส้นแบ่งการจำแนก"},initial:true},
];
export type Activation="tanh"|"relu"|"sigmoid";
export type Dataset="xor"|"linear"|"circle"|"spiral";
export type Sample={x:number;y:number;label:0|1};
export type Metrics={epoch:number;loss:number;accuracy:number};
export const MAX_EPOCHS=5000;
export const MAX_HISTORY=240;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export function seededRandom(seed:number){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
}
export function generateDataset(kind:Dataset,count:number,noise:number,seed:number):Sample[]{
  const random=seededRandom(seed);
  const n=clamp(Math.floor(count),2,256);
  const result:Sample[]=[];
  for(let i=0;i<n;i++){
    const label=(i%2) as 0|1;
    let x:number,y:number;
    if(kind==="spiral"){
      const radius=0.12+0.78*random(),theta=radius*7+label*Math.PI;
      x=radius*Math.cos(theta);y=radius*Math.sin(theta);
    }else if(kind==="circle"){
      const radius=label?0.62+random()*0.29:0.08+random()*0.33,theta=random()*Math.PI*2;
      x=radius*Math.cos(theta);y=radius*Math.sin(theta);
    }else if(kind==="linear"){
      x=(label?1:-1)*(0.18+random()*0.67);y=random()*1.8-0.9;
    }else{
      const sign=random()<0.5?-1:1;
      x=sign*(0.15+random()*0.73);y=(label?sign:-sign)*(0.15+random()*0.73);
    }
    result.push({x:clamp(x+(random()*2-1)*noise,-1,1),y:clamp(y+(random()*2-1)*noise,-1,1),label});
  }
  return result;
}
export function sigmoid(z:number){return z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));}
function activate(z:number,kind:Activation){return kind==="relu"?Math.max(0,z):kind==="sigmoid"?sigmoid(z):Math.tanh(z);}
function derivative(value:number,kind:Activation){return kind==="relu"?(value>0?1:0):kind==="sigmoid"?value*(1-value):1-value*value;}
export function binaryLoss(p:number,label:number){
  const q=clamp(p,1e-9,1-1e-9);
  return -label*Math.log(q)-(1-label)*Math.log(1-q);
}
// 2 -> H -> 1 network. Train all parameters using batch BCE gradients.
export class NeuralNetwork{
  readonly hidden:number;
  readonly activation:Activation;
  readonly wx:Float64Array;readonly wy:Float64Array;readonly bias:Float64Array;readonly output:Float64Array;
  outputBias=0;
  epoch=0;
  readonly history:Metrics[]=[];
  private readonly h:Float64Array;
  private readonly gx:Float64Array;private readonly gy:Float64Array;private readonly gb:Float64Array;private readonly go:Float64Array;
  constructor(hidden:number,activation:Activation,seed:number){
    this.hidden=clamp(Math.floor(hidden),2,16);this.activation=activation;
    const random=seededRandom(seed),scale=Math.sqrt(6/(2+this.hidden)),outScale=Math.sqrt(6/(this.hidden+1));
    const init=(s:number)=>Float64Array.from({length:this.hidden},()=> (random()*2-1)*s);
    this.wx=init(scale);this.wy=init(scale);this.bias=init(0.1);this.output=init(outScale);
    this.h=new Float64Array(this.hidden);this.gx=new Float64Array(this.hidden);this.gy=new Float64Array(this.hidden);this.gb=new Float64Array(this.hidden);this.go=new Float64Array(this.hidden);
  }
  private forward(x:number,y:number){
    let logit=this.outputBias;
    for(let j=0;j<this.hidden;j++){
      const h=activate(this.wx[j]*x+this.wy[j]*y+this.bias[j],this.activation);
      this.h[j]=h;logit+=this.output[j]*h;
    }
    return sigmoid(logit);
  }
  predict(x:number,y:number){return this.forward(x,y);}
  metrics(data:readonly Sample[]):Metrics{
    let loss=0,correct=0;
    for(const s of data){const p=this.predict(s.x,s.y);loss+=binaryLoss(p,s.label);if((p>=0.5?1:0)===s.label)correct++;}
    return {epoch:this.epoch,loss:loss/Math.max(1,data.length),accuracy:correct/Math.max(1,data.length)};
  }
  train(data:readonly Sample[],rate:number):Metrics{
    if(!data.length||this.epoch>=MAX_EPOCHS)return this.metrics(data);
    const lr=clamp(rate,0.01,1)/data.length;
    this.gx.fill(0);this.gy.fill(0);this.gb.fill(0);this.go.fill(0);
    let outputGrad=0;
    for(const s of data){
      const error=this.forward(s.x,s.y)-s.label;outputGrad+=error;
      for(let j=0;j<this.hidden;j++){
        this.go[j]+=error*this.h[j];
        const d=error*this.output[j]*derivative(this.h[j],this.activation);
        this.gx[j]+=d*s.x;this.gy[j]+=d*s.y;this.gb[j]+=d;
      }
    }
    for(let j=0;j<this.hidden;j++){
      this.wx[j]=clamp(this.wx[j]-lr*this.gx[j],-20,20);
      this.wy[j]=clamp(this.wy[j]-lr*this.gy[j],-20,20);
      this.bias[j]=clamp(this.bias[j]-lr*this.gb[j],-20,20);
      this.output[j]=clamp(this.output[j]-lr*this.go[j],-20,20);
    }
    this.outputBias=clamp(this.outputBias-lr*outputGrad,-20,20);
    this.epoch++;
    const result=this.metrics(data);
    if(this.epoch%Math.ceil(MAX_EPOCHS/MAX_HISTORY)===0){
      this.history.push(result);
      if(this.history.length>MAX_HISTORY)this.history.shift();
    }
    return result;
  }
}
