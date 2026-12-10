import { paletteFor, blend } from "../../core/colors";
import type { RendererFactory } from "../../core/runtime";
import { layerTransform, type MotionPattern } from "./model";

export const typographyRenderer: RendererFactory = (canvas) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  return {
    draw({ width, height, pixelRatio, elapsed, values }) {
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.globalAlpha = 1;
      const colors = paletteFor("typography", values);
      const ink = values.invert ? colors.background : colors.primary;
      const secondary = values.invert ? colors.background : colors.secondary;
      ctx.fillStyle = values.invert ? colors.primary : colors.background;
      ctx.fillRect(0, 0, width, height);
      const text = String(values.text);
      if (!text.trim()) return;
      const copies = Number(values.copies), scale = Number(values.size), strength = Number(values.strength);
      const typeface = values.font === "serif" ? "Georgia, serif" : values.font === "mono" ? "monospace" : "system-ui, sans-serif";
      const font = (size: number) => String(values.weight) + " " + size + "px " + typeface;
      let size = Math.max(1, Math.min(width * 0.25, height * (copies === 1 ? 0.55 : 0.28)) * scale);
      ctx.font = font(size);
      const measured = ctx.measureText(text).width;
      // Conservative width allowance keeps long strings within the frame even when stretched/offset.
      size *= Math.min(1, width * 0.59 / Math.max(1, measured));
      ctx.font = font(size);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.lineWidth = Math.max(0.65, size * 0.012);
      ctx.strokeStyle = ink; ctx.fillStyle = ink;
      for (let i = 0; i < copies; i++) {
        const layer = layerTransform(values.pattern as MotionPattern, i, copies, elapsed * Number(values.speed), Number(values.spacing), strength);
        ctx.save();
        ctx.translate(width / 2 + layer.x * width, height / 2 + layer.y * height);
        ctx.rotate(layer.angle); ctx.scale(layer.sx, layer.sy);
        ctx.strokeStyle = ctx.fillStyle = blend(secondary, ink, copies === 1 ? 1 : i / (copies - 1));
        ctx.globalAlpha = i === copies - 1 ? 1 : 0.24 + 0.55 * (i / copies);
        if (values.outline && i < copies - 1) ctx.strokeText(text, 0, 0);
        else ctx.fillText(text, 0, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
    dispose() {},
  };
};
