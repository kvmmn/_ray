import type { Membrane } from "./membrane";
import type { Body, Field, Stimulus } from "./types";

function clearField(ctx: CanvasRenderingContext2D, field: Field, body: Body): void {
  const { width: w, height: h } = field;
  if (w < 2 || h < 2) return;

  ctx.fillStyle = "#07090c";
  ctx.fillRect(0, 0, w, h);

  const g = ctx.createRadialGradient(
    body.x * w,
    body.y * h,
    0,
    body.x * w,
    body.y * h,
    Math.max(w, h) * 0.62,
  );
  g.addColorStop(0, `hsla(${body.hue}, 35%, 18%, 0.55)`);
  g.addColorStop(0.45, `hsla(${body.hue + 20}, 22%, 10%, 0.28)`);
  g.addColorStop(1, "rgba(7, 9, 12, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawRay(ctx: CanvasRenderingContext2D, body: Body, field: Field): void {
  const w = field.width;
  const h = field.height;
  if (w < 2 || h < 2) return;

  const cx = body.x * w;
  const cy = body.y * h;
  const radius = Math.min(w, h) * 0.16 * body.scale;
  const points = body.form.length;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(field.time * 0.05 * body.curiosity);

  // Soft aura
  const aura = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * 2.4);
  aura.addColorStop(0, `hsla(${body.hue + 24}, 60%, 55%, ${0.22 + body.vitality * 0.2})`);
  aura.addColorStop(1, `hsla(${body.hue}, 30%, 20%, 0)`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Outer breath
  ctx.beginPath();
  for (let i = 0; i <= points; i++) {
    const idx = i % points;
    const a = (idx / points) * Math.PI * 2;
    const wobble =
      Math.sin(field.time * (1.2 + body.warmth) + idx) * 0.06 * body.vitality +
      Math.cos(field.time * 0.7 + idx * 1.7) * 0.04 * body.tension;
    const r = radius * (body.form[idx] + wobble);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const fill = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, radius * 1.2);
  fill.addColorStop(0, `hsla(${body.hue + 18}, 70%, ${58 + body.warmth * 16}%, ${0.85 + body.vitality * 0.1})`);
  fill.addColorStop(0.5, `hsla(${body.hue}, 50%, ${38 + body.vitality * 12}%, 0.55)`);
  fill.addColorStop(1, `hsla(${body.hue - 20}, 35%, 16%, 0.05)`);
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.strokeStyle = `hsla(${body.hue + 8}, 45%, 82%, ${0.35 + body.coherence * 0.35})`;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Inner ember
  ctx.beginPath();
  ctx.arc(0, 0, radius * (0.22 + body.warmth * 0.14), 0, Math.PI * 2);
  ctx.fillStyle = `hsla(${body.hue + 30}, 80%, 72%, ${0.55 + body.vitality * 0.35})`;
  ctx.fill();

  // Sparse filaments — reaction residue
  const filaments = 5 + Math.floor(body.curiosity * 6);
  ctx.strokeStyle = `hsla(${body.hue}, 35%, 85%, ${0.16 + body.tension * 0.2})`;
  ctx.lineWidth = 1;
  for (let i = 0; i < filaments; i++) {
    const a = (i / filaments) * Math.PI * 2 + field.time * 0.2;
    const reach = radius * (1.25 + body.curiosity * 0.85 + 0.2 * Math.sin(field.time + i));
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.3, Math.sin(a) * radius * 0.3);
    ctx.quadraticCurveTo(
      Math.cos(a + 0.4) * radius * 0.9,
      Math.sin(a + 0.4) * radius * 0.9,
      Math.cos(a) * reach,
      Math.sin(a) * reach,
    );
    ctx.stroke();
  }

  ctx.restore();
}

export function createExpression(
  canvas: HTMLCanvasElement,
  membrane: Membrane,
): {
  resize: () => { w: number; h: number };
  render: (frame: {
    dt: number;
    body: Body;
    field: Field;
    stimuli: Stimulus[];
    rng?: () => number;
  }) => void;
} {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth || 1;
    const h = canvas.clientHeight || window.innerHeight || 1;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  };

  return {
    resize,
    render({ dt, body, field, stimuli, rng = Math.random }) {
      // Keep field metrics aligned with the drawable surface every frame
      if (field.width < 2 || field.height < 2) {
        const size = resize();
        field.width = size.w;
        field.height = size.h;
      }
      clearField(ctx, field, body);
      drawRay(ctx, body, field);
      membrane.express({
        dt,
        body,
        field,
        stimuli,
        rng,
        ctx2d: ctx,
        trace: () => undefined,
        ask: (kind) => stimuli.filter((s) => s.kind === kind),
      });
    },
  };
}
