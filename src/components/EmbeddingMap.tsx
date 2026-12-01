import { contourDensity } from "d3-contour";
import { geoPath } from "d3-geo";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from "d3-zoom";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Match } from "../rag/retrieve";
import type { Chunk, Doc } from "../rag/types";
import { topicColor } from "../topics";

export interface MapProps {
  docs: Doc[];
  chunks: Chunk[];
  explained: [number, number];
  /** How much of the pipeline to draw (stage index 0–6). */
  stage: number;
  queryXy: [number, number] | null;
  queryKey: string;
  top: Match[];
  mapRank: Map<string, number>;
  citations: Map<string, number>;
  focusId: string | null;
  /** Chunk being inspected in the side panel; drawn with a ring. */
  selectedId: string | null;
  hiddenDocs: Set<string>;
  onFocus: (id: string | null) => void;
  onSelect: (id: string) => void;
  onToggleDoc: (docId: string) => void;
}

const PAD = { x: 40, top: 80, bottom: 44 };

export function EmbeddingMap(props: MapProps) {
  const { docs, chunks, stage, queryXy, top, focusId, hiddenDocs, citations } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [size, setSize] = useState({ w: 640, h: 480 });
  const [t, setT] = useState<ZoomTransform>(zoomIdentity);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.6, 8])
      .on("zoom", (e: { transform: ZoomTransform }) => setT(e.transform));
    zoomRef.current = z;
    select(svg).call(z).on("dblclick.zoom", null);
    return () => {
      select(svg).on(".zoom", null);
    };
  }, []);

  const resetZoom = () => {
    if (svgRef.current && zoomRef.current) {
      select(svgRef.current).call(zoomRef.current.transform, zoomIdentity);
    }
  };

  // Equal units on both axes, so 2D distances are not stretched.
  const scale = useMemo(() => {
    const xs = chunks.map((c) => c.xy[0]);
    const ys = chunks.map((c) => c.xy[1]);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const unit = Math.min(
      (size.w - PAD.x * 2) / (x1 - x0 || 1),
      (size.h - PAD.top - PAD.bottom) / (y1 - y0 || 1),
    );
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    return (p: [number, number]): [number, number] => [
      size.w / 2 + (p[0] - cx) * unit,
      PAD.top + (size.h - PAD.top - PAD.bottom) / 2 - (p[1] - cy) * unit, // y up
    ];
  }, [chunks, size.w, size.h]);

  const base = useMemo(
    () => new Map(chunks.map((c) => [c.id, scale(c.xy)] as const)),
    [chunks, scale],
  );

  const contours = useMemo(() => {
    const path = geoPath();
    return docs.map((doc) => {
      const pts = chunks.filter((c) => c.docId === doc.id).map((c) => base.get(c.id)!);
      const density = contourDensity<[number, number]>()
        .x((p) => p[0])
        .y((p) => p[1])
        .size([size.w, size.h])
        .bandwidth(Math.max(14, Math.min(size.w, size.h) / 24))
        .thresholds(4)(pts);
      // Label sits above the cluster's core (points near the median), ignoring outliers.
      const median = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
      const mx = median(pts.map((p) => p[0]));
      const my = median(pts.map((p) => p[1]));
      const core = pts.filter((p) => Math.hypot(p[0] - mx, p[1] - my) < Math.min(size.w, size.h) / 7);
      const cx = mx;
      const cy = Math.min(...(core.length ? core : pts).map((p) => p[1]));
      return {
        doc,
        paths: density.map((d) => path(d) ?? ""),
        center: [cx, cy] as [number, number],
      };
    });
  }, [docs, chunks, base, size.w, size.h]);

  const screen = (p: [number, number]): [number, number] => [t.applyX(p[0]), t.applyY(p[1])];
  const showPoints = stage >= 2;
  const showQuery = stage >= 4 && queryXy !== null;
  const showMatches = stage >= 5 && showQuery;
  const q = queryXy ? screen(scale(queryXy)) : null;
  const topIds = new Set(top.map((m) => m.chunk.id));
  const ringRadius =
    showMatches && q && top.length
      ? Math.max(...top.map((m) => dist(q, screen(base.get(m.chunk.id)!)))) + 10
      : 0;

  const focusChunk = focusId ? chunks.find((c) => c.id === focusId) : undefined;
  const focusPos = focusChunk ? screen(base.get(focusChunk.id)!) : null;
  const focusScore = focusChunk
    ? props.top.find((m) => m.chunk.id === focusChunk.id)?.score
    : undefined;

  return (
    <div className="map" ref={wrapRef}>
      <svg
        ref={svgRef}
        width={size.w}
        height={size.h}
        className="map-svg"
        role="img"
        aria-label="Meaning map: each dot is one chunk, placed by its embedding. Similar text sits closer together."
        onClick={(e) => {
          if (e.target === svgRef.current) props.onFocus(null);
        }}
      >
        <defs>
          <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" className="grid-line" />
          </pattern>
        </defs>
        <rect width={size.w} height={size.h} fill="url(#grid)" pointerEvents="none" />

        <g
          transform={`translate(${t.x},${t.y}) scale(${t.k})`}
          className={`contours ${stage >= 3 ? "is-on" : ""}`}
          pointerEvents="none"
        >
          {contours.map(({ doc, paths }) =>
            hiddenDocs.has(doc.id)
              ? null
              : paths.map((d, i) => (
                  <path
                    key={`${doc.id}-${i}`}
                    d={d}
                    fill={topicColor(doc.id)}
                    fillOpacity={0.05 + i * 0.025}
                    stroke={topicColor(doc.id)}
                    strokeOpacity={0.35}
                    vectorEffect="non-scaling-stroke"
                  />
                )),
          )}
        </g>

        {stage >= 3 &&
          contours.map(({ doc, center }) =>
            hiddenDocs.has(doc.id) ? null : (
              <text
                key={doc.id}
                className="island-label"
                x={t.applyX(center[0])}
                y={t.applyY(center[1]) - 16}
                fill={topicColor(doc.id)}
              >
                {doc.topic}
              </text>
            ),
          )}

        {showMatches && q && (
          <g className="matches" key={`m-${props.queryKey}`}>
            <circle className="range-ring" cx={q[0]} cy={q[1]} r={ringRadius} />
            {top.map((m, i) => {
              const p = screen(base.get(m.chunk.id)!);
              return (
                <line
                  key={m.chunk.id}
                  className="match-line"
                  x1={q[0]}
                  y1={q[1]}
                  x2={p[0]}
                  y2={p[1]}
                  style={{ animationDelay: `${i * 70}ms` }}
                  strokeWidth={1 + m.score * 2.5}
                />
              );
            })}
          </g>
        )}

        {showPoints && (
          <g className="points">
            {chunks.map((c, i) => {
              if (hiddenDocs.has(c.docId)) return null;
              const [x, y] = screen(base.get(c.id)!);
              const isTop = showMatches && topIds.has(c.id);
              const dim = showMatches && !isTop;
              const isFocus = c.id === focusId || c.id === props.selectedId;
              return (
                <g
                  key={c.id}
                  className={`point ${isTop ? "is-top" : ""} ${dim ? "is-dim" : ""} ${isFocus ? "is-focus" : ""}`}
                  transform={`translate(${x},${y})`}
                  style={{ animationDelay: stage === 2 ? `${i * 12}ms` : undefined }}
                  onMouseEnter={() => props.onFocus(c.id)}
                  onMouseLeave={() => props.onFocus(null)}
                  onClick={() => props.onSelect(c.id)}
                >
                  <circle r={14} className="hit" />
                  <circle r={isTop ? 7 : 5} fill={topicColor(c.docId)} className="dot" />
                  {isTop && stage >= 5 && (
                    <text className="rank-label" x={10} y={-9}>
                      {citations.get(c.id)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        )}

        {showQuery && q && (
          <g
            className="query-pin"
            transform={`translate(${q[0]},${q[1]})`}
            key={`q-${props.queryKey}`}
          >
            <circle r={18} className="pin-pulse" />
            <path d="M -11 0 H 11 M 0 -11 V 11" className="pin-cross" />
            <circle r={6} className="pin-core" />
            <text
              x={q[0] > size.w - 120 ? -14 : 14}
              y={22}
              textAnchor={q[0] > size.w - 120 ? "end" : "start"}
              className="pin-label"
            >
              your question
            </text>
          </g>
        )}
      </svg>

      {!showPoints && (
        <div className="map-empty">
          <p>Chunks appear here once they are embedded.</p>
          <p className="muted">Each dot will be one passage, placed by meaning.</p>
        </div>
      )}

      {focusChunk && focusPos && (
        <div
          className="tooltip"
          style={{
            left: Math.min(Math.max(focusPos[0], 140), size.w - 140),
            top: focusPos[1],
            transform:
              focusPos[1] > size.h / 2
                ? "translate(-50%, calc(-100% - 16px))"
                : "translate(-50%, 16px)",
          }}
          role="status"
        >
          <div className="tooltip-head">
            <span className="dot-swatch" style={{ background: topicColor(focusChunk.docId) }} />
            {docs.find((d) => d.id === focusChunk.docId)?.title} · chunk {focusChunk.index + 1}
            {focusScore !== undefined && stage >= 5 && <b>{focusScore.toFixed(3)}</b>}
          </div>
          <p>{truncate(focusChunk.text, 190)}</p>
        </div>
      )}

      <div className="map-legend">
        {docs.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`legend-item ${hiddenDocs.has(d.id) ? "is-off" : ""}`}
            onClick={() => props.onToggleDoc(d.id)}
            aria-pressed={!hiddenDocs.has(d.id)}
            title={hiddenDocs.has(d.id) ? `Show ${d.topic}` : `Hide ${d.topic}`}
          >
            <span className="dot-swatch" style={{ background: topicColor(d.id) }} />
            {d.topic}
          </button>
        ))}
      </div>

      <div className="map-tools">
        <span className="muted">
          Map keeps {Math.round((props.explained[0] + props.explained[1]) * 100)}% of the variation
        </span>
        {t.k !== 1 || t.x !== 0 || t.y !== 0 ? (
          <button type="button" className="ghost-btn" onClick={resetZoom}>
            Reset view
          </button>
        ) : (
          <span className="muted">Zoom and drag to explore</span>
        )}
      </div>

      <table className="sr-only">
        <caption>Chunks on the map</caption>
        <thead>
          <tr>
            <th>Document</th>
            <th>Chunk</th>
            <th>Similarity to question</th>
          </tr>
        </thead>
        <tbody>
          {props.top.map((m) => (
            <tr key={m.chunk.id}>
              <td>{m.chunk.docId}</td>
              <td>{m.chunk.index + 1}</td>
              <td>{m.score.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function dist(a: [number, number], b: [number, number]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function truncate(text: string, n: number) {
  return text.length > n ? `${text.slice(0, n).trimEnd()}…` : text;
}
