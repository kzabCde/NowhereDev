import type { Parameter, Values } from "./parameters";

export type RGB = [number, number, number];
export type Palette = { primary: string; secondary: string; background: string; custom: boolean };
const BG = "#101315";
const MONO = "#e8e8e5";
const preset = (primary: string, secondary = primary, background = BG): Palette => ({ primary, secondary, background, custom: false });
const defaults: Record<string, Palette> = { fluid: preset("#52e0ef"), neural: preset("#9be8ef", "#f4c47c"), shader: preset("#ffffff"), typography: preset(MONO) };
const named: Record<string, Palette> = { mono: preset(MONO), cyan: preset("#9be8ef"), amber: preset("#f4c47c"), ember: preset("#ff743e"), violet: preset("#bb97ff") };
export function normalizeColor(raw: unknown, fallback = MONO): string {
  return typeof raw === "string" && /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : fallback;
}
export function hexToRgb(hex: string): RGB {
  const h = normalizeColor(hex).slice(1);
  return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)];
}
export function rgbToHex(rgb: RGB): string {
  return "#" + rgb.map(v => Math.round(Math.max(0,Math.min(255,Number.isFinite(v)?v:0))).toString(16).padStart(2,"0")).join("");
}
export function blend(a: string,b: string,t: number): string {
  const x=hexToRgb(a),y=hexToRgb(b),f=Math.max(0,Math.min(1,t));
  return rgbToHex(x.map((v,i)=>v+(y[i]-v)*f) as RGB);
}
export function alpha(hex:string,opacity:number):string { return "rgba("+hexToRgb(hex).join(",")+","+Math.max(0,Math.min(1,opacity))+")"; }
export function paletteFor(slug:string, values:Values):Palette {
  const original=defaults[slug]??preset(MONO);
  if(values.palette==="custom") return {primary:normalizeColor(values.colorPrimary,original.primary),secondary:normalizeColor(values.colorSecondary,original.secondary),background:normalizeColor(values.colorBackground,original.background),custom:true};
  if(slug==="fluid"&&values.palette==="cyan")return original;
  if(slug==="fluid"&&values.palette==="mono")return preset("#ebebeb");
  return typeof values.palette==="string"&&Object.prototype.hasOwnProperty.call(named,values.palette)?named[values.palette]:original;
}
export function withPalette(schema:readonly Parameter[],slug:string):readonly Parameter[]{
  const original=defaults[slug]??preset(MONO);
  const custom={value:"custom",label:{en:"Custom RGB",th:"กำหนด RGB เอง"}};
  const existing=schema.find(p=>p.id==="palette");
  const field:Parameter=existing?.kind==="select"?{...existing,options:[...existing.options,custom]}:{id:"palette",kind:"select",label:{en:"Palette",th:"ชุดสี"},initial:"original",options:[{value:"original",label:{en:"Original",th:"สีดั้งเดิม"}},custom]};
  const colors:Parameter[]=[
    {id:"colorPrimary",kind:"color",label:{en:"Primary color",th:"สีหลัก"},initial:original.primary},
    {id:"colorSecondary",kind:"color",label:{en:"Secondary color",th:"สีรอง"},initial:original.secondary},
    {id:"colorBackground",kind:"color",label:{en:"Background color",th:"สีพื้นหลัง"},initial:original.background},
  ];
  return [...schema.filter(p=>p.id!=="palette"),field,...colors];
}
