import { FFT_SIZE, MAX_AUDIO_BYTES } from "./model";

export type SourceMode="demo"|"file"|"microphone";
export class AudioSource {
  mode:SourceMode="demo";
  private generation=0;
  private context?:AudioContext;
  private analyser?:AnalyserNode;
  private node?:AudioNode;
  private stream?:MediaStream;
  private element?:HTMLAudioElement;
  private url?:string;

  stop(){
    this.generation++;
    this.mode="demo";
    if(this.element){this.element.onended=null;this.element.onerror=null;this.element.pause();this.element.removeAttribute("src");this.element.load();}
    this.stream?.getTracks().forEach(track=>track.stop());
    try{this.node?.disconnect();}catch{}
    try{this.analyser?.disconnect();}catch{}
    if(this.context&&this.context.state!=="closed")void this.context.close().catch(()=>{});
    if(this.url)URL.revokeObjectURL(this.url);
    this.context=undefined;this.analyser=undefined;this.node=undefined;this.stream=undefined;this.element=undefined;this.url=undefined;
  }
  private setup(){
    this.stop();
    const token=this.generation;
    const context=new AudioContext();
    this.context=context;
    const analyser=context.createAnalyser();
    analyser.fftSize=FFT_SIZE;
    this.analyser=analyser;
    return {token,context,analyser};
  }
  private current(token:number){return token===this.generation;}
  async startFile(file:File, onEnded:()=>void){
    if(file.size>MAX_AUDIO_BYTES||file.size===0)throw new Error("invalid-file");
    let token:number|undefined;
    try{
      const setup=this.setup();token=setup.token;
      const {context,analyser}=setup;
      const element=new Audio();
      this.element=element;
      this.url=URL.createObjectURL(file);
      element.src=this.url;
      element.preload="auto";
      const node=context.createMediaElementSource(element);
      this.node=node;node.connect(analyser);analyser.connect(context.destination);
      element.onended=()=>{if(this.current(setup.token)){this.stop();onEnded();}};
      element.onerror=()=>{if(this.current(setup.token)){this.stop();onEnded();}};
      await Promise.all([context.resume(),element.play()]);
      if(!this.current(token))return false;
      this.mode="file";return true;
    }catch(error){if(token!==undefined&&!this.current(token))return false;this.stop();throw error;}
  }
  async startMicrophone(){
    if(!navigator.mediaDevices?.getUserMedia)throw new Error("microphone-unavailable");
    let token:number|undefined;
    try{
      const setup=this.setup();token=setup.token;
      const {context,analyser}=setup;
      const resume=context.resume();
      // Attach a rejection handler immediately while the permission prompt is pending.
      void resume.catch(()=>{});
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(!this.current(token)){stream.getTracks().forEach(track=>track.stop());return false;}
      this.stream=stream;
      await resume;
      if(!this.current(token))return false;
      const node=context.createMediaStreamSource(stream);
      this.node=node;node.connect(analyser); // Never connect microphone to speakers.
      this.mode="microphone";return true;
    }catch(error){if(token!==undefined&&!this.current(token))return false;this.stop();throw error;}
  }
  read(frequency:Uint8Array<ArrayBuffer>,wave:Uint8Array<ArrayBuffer>,smoothing:number){
    if(!this.analyser||this.mode==="demo")return false;
    this.analyser.smoothingTimeConstant=smoothing;
    this.analyser.getByteFrequencyData(frequency);
    this.analyser.getByteTimeDomainData(wave);
    return true;
  }
}
