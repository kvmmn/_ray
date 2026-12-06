import type { Field } from "./types";

export function createField(width: number, height: number): Field {
  return {
    width,
    height,
    time: 0,
    noise: 0.12,
    drift: 0,
    pressure: null,
  };
}

export function resizeField(field: Field, width: number, height: number): void {
  field.width = width;
  field.height = height;
}

export function advanceField(field: Field, dt: number): void {
  field.time += dt;
  field.drift += (Math.sin(field.time * 0.07) * 0.002 - field.drift) * 0.04;
  field.noise = 0.08 + 0.06 * (0.5 + 0.5 * Math.sin(field.time * 0.13));
  if (field.pressure) {
    field.pressure.force *= Math.pow(0.15, dt);
    if (field.pressure.force < 0.01) field.pressure = null;
  }
}
