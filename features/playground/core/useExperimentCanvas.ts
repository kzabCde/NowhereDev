"use client";

import { useEffect, useRef, useState } from "react";
import { canvasSize, frameDelta, pointerSample, type NavigationSample, type PointerSample, type Renderer, type RendererFactory } from "./runtime";
import type { Values } from "./parameters";

export function useExperimentCanvas(factory: RendererFactory, values: Values, playing: boolean, resetToken: number, minFrameInterval = 0, revision = 0, immersive = false, onNavigation?: (patch: Values) => void) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ values, playing, immersive });
  const navigationChange=useRef(onNavigation);
  useEffect(()=>{navigationChange.current=onNavigation;},[onNavigation]);
  const invalidate = useRef<() => void>(() => {});
  const interact = useRef<() => void>(() => {});
  const stepOnce = useRef<() => void>(() => {});
  const [error, setError] = useState(false);

  useEffect(() => {
    latest.current = { values, playing, immersive };
    invalidate.current();
  }, [values, playing, revision, immersive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: Renderer | undefined;
    let stopped = false;
    let raf: number | null = null;
    let elapsed = 0;
    let previous: number | null = null;
    let dirty = true;
    let manualStep = false;
    let visible = true;
    let intersection: IntersectionObserver | undefined;
    let disposed = false;
    let size = canvasSize(1, 1, 1);
    let measure = true, lastDpr = 0;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cancel = () => { if (raf !== null) cancelAnimationFrame(raf); raf = null; previous = null; };
    const dispose = () => { if (!disposed) { disposed = true; try { renderer?.dispose(); } catch {} } };
    const fail = () => { stopped = true; cancel(); dispose(); setError(true); };
    const resize = () => {
      if (stopped || !renderer) return;
      const dpr=window.devicePixelRatio||1;
      if(!measure&&lastDpr===dpr)return;
      measure=false;lastDpr=dpr;
      const bounds = canvas.getBoundingClientRect();
      const next = canvasSize(bounds.width, bounds.height, dpr);
      if (next.width !== size.width || next.height !== size.height || next.pixelRatio !== size.pixelRatio || canvas.width !== next.backingWidth || canvas.height !== next.backingHeight) {
        size = next;
        if (canvas.width !== size.backingWidth) canvas.width = size.backingWidth;
        if (canvas.height !== size.backingHeight) canvas.height = size.backingHeight;
        renderer.resize?.(size.width, size.height, size.pixelRatio);
      }
    };
    const tick = (now: number) => {
      raf = null;
      if (stopped || document.hidden || !renderer) return;
      try {
        resize();
        const animate = latest.current.playing && !motion.matches && visible;
        if (animate && !dirty && previous !== null && now - previous < minFrameInterval - 1) { raf = requestAnimationFrame(tick); return; }
        const delta = animate ? frameDelta(previous, now) : 0;
        elapsed += delta;
        previous = animate ? now : null;
        if (animate || dirty) renderer.draw({ width: size.width, height: size.height, pixelRatio: size.pixelRatio, elapsed, delta, values: latest.current.values, manualStep, immersive: latest.current.immersive, updateValues: patch=>{latest.current={...latest.current,values:{...latest.current.values,...patch}};navigationChange.current?.(patch);} });
        manualStep = false;
        dirty = false;
        if (animate) raf = requestAnimationFrame(tick);
      } catch { fail(); }
    };
    const schedule = () => {
      dirty = true;
      if (!latest.current.playing || motion.matches || !visible) previous = null;
      if (!stopped && !document.hidden && raf === null) raf = requestAnimationFrame(tick);
    };
    let activeId: number | null = null;
    let sample: PointerSample | undefined;
    const deliver = (next: PointerSample) => {
      if (stopped || !renderer?.pointer) return;
      try { renderer.pointer(next); schedule(); } catch { fail(); }
    };
    const updatePointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      sample = pointerSample((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, sample);
      deliver(sample);
    };
    // Optional camera navigation is isolated from existing single-pointer tools.
    const navPoints=new Map<number,{x:number;y:number}>();
    const navigationEnabled=()=>!!renderer?.navigation?.enabled(latest.current.values);
    const navApply=(gesture:NavigationSample)=>{
      if(stopped||!renderer?.navigation||!navigationEnabled())return;
      try{
        const patch=renderer.navigation.apply(gesture,latest.current.values);
        latest.current={...latest.current,values:{...latest.current.values,...patch}};
        navigationChange.current?.(patch);schedule();
      }catch{fail();}
    };
    const clearNavigation=()=>{
      const ids=[...navPoints.keys()];navPoints.clear();
      for(const id of ids){try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch{}}
    };
    const down = (event: PointerEvent) => {
      if(navigationEnabled()&&activeId===null&&event.button===0){
        if(navPoints.size>=2)return;
        navPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});
        try{canvas.setPointerCapture(event.pointerId);}catch{}
        return;
      }
      if(navPoints.size)return;
      if (!renderer?.pointer || activeId !== null || event.button !== 0) return;
      activeId = event.pointerId;
      sample = undefined;
      try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer may already be gone */ }
      updatePointer(event);
    };
    const move = (event: PointerEvent) => {
      const old=navPoints.get(event.pointerId);
      if(old){
        if(!navigationEnabled()){clearNavigation();return;}
        const side=Math.max(1,Math.min(size.width,size.height)),next={x:event.clientX,y:event.clientY};
        const other=[...navPoints.entries()].find(([id])=>id!==event.pointerId)?.[1];
        navPoints.set(event.pointerId,next);
        if(other){
          const before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(next.x-other.x,next.y-other.y);
          navApply({kind:"pinch",dx:(next.x-old.x)/side/2,dy:(next.y-old.y)/side/2,scale:before>4?after/before:1});
        }else navApply({kind:"drag",dx:(next.x-old.x)/side,dy:(next.y-old.y)/side,scale:1});
        return;
      }
      if(event.pointerId===activeId)updatePointer(event);
    };
    const wheel=(event:WheelEvent)=>{
      if(!navigationEnabled())return;
      event.preventDefault();
      const dy=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?size.height:1);
      navApply({kind:"wheel",dx:0,dy:0,scale:Math.exp(Math.max(-0.7,Math.min(0.7,-dy*0.002)))});
    };
    const release = (cancelled = true) => {
      clearNavigation();
      const id = activeId;
      activeId = null;
      if (sample) {
        if(cancelled&&renderer?.cancelInteraction&&!stopped){try{renderer.cancelInteraction();schedule();}catch{fail();}}
        else deliver({ ...sample, dx: 0, dy: 0, active: false, cancelled });
      }
      sample = undefined;
      if (id !== null) { try { if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id); } catch {} }
    };
    const up = (event: PointerEvent) => {
      if(navPoints.has(event.pointerId)){
        if(event.type!=="pointerup"){clearNavigation();return;}
        navPoints.delete(event.pointerId);
        try{if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);}catch{}
        return;
      }
      if(event.pointerId===activeId){if(event.type==="pointerup")updatePointer(event);release(event.type!=="pointerup");}
    };
    const blur = () => release();
    const visibility = () => { if (document.hidden) { release(); cancel(); } else schedule(); };
    const onMotion = () => { cancel(); schedule(); };
    const onResize = () => {measure=true;schedule();};
    let observer: ResizeObserver | undefined;
    setError(false);
    try {
      renderer = factory(canvas);
      invalidate.current = onResize;
      stepOnce.current = () => { manualStep = true; schedule(); };
      if (renderer.pointer) {
        interact.current = () => {
          const center = pointerSample(0.5, 0.5);
          deliver(center);
          deliver({ ...center, active: false });
        };
        if(renderer.navigation)canvas.addEventListener("wheel",wheel,{passive:false});
        canvas.addEventListener("pointerdown", down);
        canvas.addEventListener("pointermove", move);
        canvas.addEventListener("pointerup", up);
        canvas.addEventListener("pointercancel", up);
        canvas.addEventListener("lostpointercapture", up);
        window.addEventListener("blur", blur);
      }
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(onResize);
        observer.observe(canvas);
      }
      if (typeof IntersectionObserver !== "undefined") {
        intersection = new IntersectionObserver(([entry]) => {
          if (!entry) return;
          visible = entry.isIntersecting;
          if (!visible) { release(); cancel(); }
          else onResize();
        });
        intersection.observe(canvas);
      }
      window.addEventListener("resize", onResize);
      document.addEventListener("visibilitychange", visibility);
      motion.addEventListener("change", onMotion);
      schedule();
    } catch { fail(); }
    return () => {
      stopped = true;
      cancel();
      release();
      invalidate.current = () => {};
      interact.current = () => {};
      stepOnce.current = () => {};
      canvas.removeEventListener("wheel",wheel);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("lostpointercapture", up);
      window.removeEventListener("blur", blur);
      observer?.disconnect();
      intersection?.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", onMotion);
      dispose();
    };
  }, [factory, resetToken, minFrameInterval]);

  return { canvasRef, error, interact, stepOnce };
}
