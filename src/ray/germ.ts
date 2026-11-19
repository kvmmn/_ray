import { birthBody } from "./body";
import { createChannel } from "./channel";
import { createExpression } from "./express";
import { createField, resizeField } from "./field";
import { createMembrane } from "./membrane";
import { createPulse } from "./pulse";
import { createTrace } from "./trace";
import { breathTendency } from "../tendencies/breath";
import { echoTendency } from "../tendencies/echo";

export type Ray = ReturnType<typeof germinate>;

/**
 * Germination — stage one.
 * Ray exists, pulses, leaves trace, and can grow tendencies through the membrane.
 */
export function germinate(canvas: HTMLCanvasElement) {
  const body = birthBody();
  const field = createField(canvas.clientWidth || 1, canvas.clientHeight || 1);
  const membrane = createMembrane();
  const channel = createChannel();
  const trace = createTrace();
  const expression = createExpression(canvas, membrane);

  membrane.attach(breathTendency());
  membrane.attach(echoTendency());

  const syncSize = () => {
    const { w, h } = expression.resize();
    resizeField(
      field,
      w || canvas.clientWidth || window.innerWidth,
      h || canvas.clientHeight || window.innerHeight,
    );
  };

  const pulse = createPulse({
    body,
    field,
    membrane,
    channel,
    trace,
    onFrame: expression.render,
  });

  syncSize();
  requestAnimationFrame(syncSize);
  window.addEventListener("resize", syncSize);

  let lastTouchSignal = 0;

  // Field touch → soft stimulus, not control
  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    field.pressure = { x, y, force: 1 };
    channel.send("touch", 0.65, { x, y });
    lastTouchSignal = performance.now();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (e.buttons === 0) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    field.pressure = { x, y, force: 0.85 };
    const now = performance.now();
    if (now - lastTouchSignal > 120) {
      channel.send("touch", 0.28, { x, y });
      lastTouchSignal = now;
    }
  });

  trace.push("Ray germinates", "germ");

  return {
    body,
    field,
    membrane,
    channel,
    trace,
    pulse,
    phase: () => {
      const ids = membrane.list().map((t) => t.id);
      if (ids.includes("echo")) return "echoing";
      if (body.age > 30) return "stirring";
      return "germ";
    },
    dispose() {
      pulse.stop();
      window.removeEventListener("resize", syncSize);
    },
  };
}
