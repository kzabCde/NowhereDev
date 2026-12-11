import type { Values } from "./parameters";

export type Frame = {
  width: number; height: number; pixelRatio: number;
  elapsed: number; delta: number; values: Values; manualStep?: boolean; immersive?: boolean; updateValues?: (patch:Values)=>void;
};
export type PointerSample = { x: number; y: number; dx: number; dy: number; active: boolean; cancelled?: boolean };
export function pointerSample(x: number, y: number, previous?: PointerSample): PointerSample {
  const clamp = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0.5));
  const nx = clamp(x), ny = clamp(y);
  return { x: nx, y: ny, dx: previous?.active ? Math.max(-0.2, Math.min(0.2, nx - previous.x)) : 0, dy: previous?.active ? Math.max(-0.2, Math.min(0.2, ny - previous.y)) : 0, active: true };
}
export type NavigationSample = {kind:"drag"|"pinch"|"wheel";dx:number;dy:number;scale:number};
export type Renderer = {
  navigation?: {enabled:(values:Values)=>boolean;apply:(sample:NavigationSample,values:Values)=>Values};
  pointer?: (sample: PointerSample) => void;
  cancelInteraction?: () => void;
  resize?: (width: number, height: number, pixelRatio: number) => void;
  draw: (frame: Frame) => void;
  dispose: () => void;
};
export type RendererFactory = (canvas: HTMLCanvasElement) => Renderer;
export const MAX_PIXELS = 4_000_000;
export function canvasSize(width: number, height: number, deviceRatio: number) {
  const w = Math.max(1, Math.floor(Number.isFinite(width) ? width : 1));
  const h = Math.max(1, Math.floor(Number.isFinite(height) ? height : 1));
  const ratio = Math.min(2, 4096 / w, 4096 / h, Math.max(1, Number.isFinite(deviceRatio) ? deviceRatio : 1), Math.sqrt(MAX_PIXELS / w / h));
  return { width: w, height: h, pixelRatio: ratio, backingWidth: Math.max(1, Math.floor(w * ratio)), backingHeight: Math.max(1, Math.floor(h * ratio)) };
}
export function frameInterval(slug: string) {
  return ["fluid", "shader", "neural"].includes(slug) ? 1000 / 30 : 0;
}
export function frameDelta(previous: number | null, now: number) {
  return previous === null ? 0 : Math.max(0, Math.min(0.05, (now - previous) / 1000));
}
