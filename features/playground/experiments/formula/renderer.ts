import { paletteFor, blend } from "../../core/colors";
import type { RendererFactory } from "../../core/runtime";
import { curvePoint, curvePeriod, formulaFamily, formulaSamples } from "./model";

export const formulaRenderer: RendererFactory = (canvas) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  return {
    draw({ width, height, pixelRatio, elapsed, values }) {
      const colors = paletteFor("formula", values);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.background;
      ctx.fillRect(0, 0, width, height);
      if (values.grid) {
        ctx.strokeStyle = colors.custom ? blend(colors.background, colors.secondary, 0.16) : "#292e31"; ctx.lineWidth = 1; ctx.beginPath();
        for (let x = width / 2 % 32; x < width; x += 32) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
        for (let y = height / 2 % 32; y < height; y += 32) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
        ctx.stroke();
      }
      const family = formulaFamily(values);
      const a = Number(values.a), b = Number(values.b);
      const period = curvePeriod(family, a, b), samples = formulaSamples(family, a, b);
      const phase = Number(values.phase) * Math.PI / 180 + elapsed * Number(values.speed);
      const layers = Number(values.layers), amplitude = Number(values.amplitude);
      const radius = Math.max(1, Math.min(width, height) * 0.43);
      ctx.strokeStyle = colors.primary;
      ctx.lineWidth = Number(values.line);
      ctx.lineJoin = "round";
      for (let layer = 0; layer < layers; layer++) {
        const spread = layers === 1 ? 0 : layer / (layers - 1);
        if (colors.custom) ctx.strokeStyle = blend(colors.primary, colors.secondary, spread);
        ctx.globalAlpha = 0.3 + 0.65 * (1 - spread);
        const scale = radius * (1 - spread * 0.24);
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const [x, y] = curvePoint(family, i / samples * period, a, b, phase + spread * 0.55, amplitude);
          const px = width / 2 + x * scale, py = height / 2 - y * scale;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.custom ? colors.secondary : "#9ca3a5"; ctx.font = "11px monospace";
      ctx.fillText(family.toUpperCase() + " / " + a + ":" + b, 12, height - 12, Math.max(1, width - 24));
    },
    dispose() {},
  };
};
