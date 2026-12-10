"use client";

import { useEffect, useRef, useState } from "react";
import { canvasSize, frameDelta, type Renderer, type RendererFactory } from "./runtime";
import type { Values } from "./parameters";

export function useExperimentCanvas(factory: RendererFactory, values: Values, playing: boolean, resetToken: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ values, playing });
  const invalidate = useRef<() => void>(() => {});
  const [error, setError] = useState(false);

  useEffect(() => {
    latest.current = { values, playing };
    invalidate.current();
  }, [values, playing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: Renderer | undefined;
    let stopped = false;
    let raf: number | null = null;
    let elapsed = 0;
    let previous: number | null = null;
    let dirty = true;
    let size = canvasSize(1, 1, 1);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cancel = () => { if (raf !== null) cancelAnimationFrame(raf); raf = null; previous = null; };
    const fail = () => { stopped = true; cancel(); setError(true); };
    const resize = () => {
      if (stopped || !renderer) return;
      const bounds = canvas.getBoundingClientRect();
      const next = canvasSize(bounds.width, bounds.height, window.devicePixelRatio || 1);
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
        const animate = latest.current.playing && !motion.matches;
        const delta = animate ? frameDelta(previous, now) : 0;
        elapsed += delta;
        previous = animate ? now : null;
        if (animate || dirty) renderer.draw({ width: size.width, height: size.height, pixelRatio: size.pixelRatio, elapsed, delta, values: latest.current.values });
        dirty = false;
        if (animate) raf = requestAnimationFrame(tick);
      } catch { fail(); }
    };
    const schedule = () => {
      dirty = true;
      if (!latest.current.playing || motion.matches) previous = null;
      if (!stopped && !document.hidden && raf === null) raf = requestAnimationFrame(tick);
    };
    const visibility = () => { if (document.hidden) cancel(); else schedule(); };
    const onMotion = () => { cancel(); schedule(); };
    let observer: ResizeObserver | undefined;
    setError(false);
    try {
      renderer = factory(canvas);
      invalidate.current = schedule;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(schedule);
        observer.observe(canvas);
      }
      window.addEventListener("resize", schedule);
      document.addEventListener("visibilitychange", visibility);
      motion.addEventListener("change", onMotion);
      schedule();
    } catch { fail(); }
    return () => {
      stopped = true;
      cancel();
      invalidate.current = () => {};
      observer?.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", onMotion);
      try { renderer?.dispose(); } catch { /* allow remaining React cleanup */ }
    };
  }, [factory, resetToken]);

  return { canvasRef, error };
}
