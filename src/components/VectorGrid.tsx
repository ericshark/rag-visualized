import { memo } from "react";
import type { Vector } from "../rag/types";

interface Props {
  vector: Vector;
  label: string;
  columns?: number;
  /** Values at or beyond this magnitude get full color. */
  scale?: number;
}

const NEG = [46, 92, 158];
const POS = [196, 83, 43];
const MID = [244, 246, 248];

function color(v: number, scale: number) {
  const t = Math.max(-1, Math.min(1, v / scale));
  const end = t < 0 ? NEG : POS;
  const a = Math.abs(t) ** 0.8;
  const c = MID.map((m, i) => Math.round(m + (end[i] - m) * a));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** A 384-number embedding drawn as a grid of colored cells. */
export const VectorGrid = memo(function VectorGrid({
  vector,
  label,
  columns = 32,
  scale = 0.12,
}: Props) {
  const rows = Math.ceil(vector.length / columns);
  return (
    <figure className="vector-grid">
      <svg
        viewBox={`0 0 ${columns} ${rows}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label}: ${vector.length} numbers. First values ${vector
          .slice(0, 4)
          .map((v) => v.toFixed(3))
          .join(", ")}`}
      >
        {vector.map((v, i) => (
          <rect
            key={i}
            x={i % columns}
            y={Math.floor(i / columns)}
            width={0.92}
            height={0.92}
            fill={color(v, scale)}
          >
            <title>{`dim ${i}: ${v.toFixed(4)}`}</title>
          </rect>
        ))}
      </svg>
      <figcaption>
        <span>{label}</span>
        <code>
          [
          {vector
            .slice(0, 5)
            .map((v) => (v >= 0 ? " " : "") + v.toFixed(3))
            .join(",")}
          , … {vector.length - 5} more]
        </code>
      </figcaption>
    </figure>
  );
});

export function VectorLegend() {
  return (
    <div className="vector-legend" aria-hidden="true">
      <span className="swatch" style={{ background: color(-1, 1) }} /> negative
      <span
        className="swatch"
        style={{ background: color(0, 1), outline: "1px solid var(--rule)" }}
      />{" "}
      near zero
      <span className="swatch" style={{ background: color(1, 1) }} /> positive
    </div>
  );
}
