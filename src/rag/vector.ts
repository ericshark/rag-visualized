import type { Vector } from "./types";

export function dot(a: Vector, b: Vector): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function norm(a: Vector): number {
  return Math.sqrt(dot(a, a));
}

export function cosine(a: Vector, b: Vector): number {
  const d = norm(a) * norm(b);
  return d === 0 ? 0 : dot(a, b) / d;
}

export function normalize(a: Vector): Vector {
  const n = norm(a);
  return n === 0 ? a.slice() : a.map((x) => x / n);
}

export function round(a: Vector, digits = 4): Vector {
  const f = 10 ** digits;
  return a.map((x) => Math.round(x * f) / f);
}
