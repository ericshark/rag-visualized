import type { Pca, Vector } from "./types";
import { dot, norm } from "./vector";

/**
 * Fit a 2-component PCA with power iteration and deflation.
 * Deterministic: starts from a fixed vector, and each axis is oriented so its
 * largest-magnitude weight is positive.
 */
export function fitPca(rows: Vector[], iterations = 300): Pca {
  const n = rows.length;
  const d = rows[0].length;
  const mean = new Array<number>(d).fill(0);
  for (const r of rows) for (let k = 0; k < d; k++) mean[k] += r[k] / n;
  const centered = rows.map((r) => r.map((x, k) => x - mean[k]));

  const totalVariance = centered.reduce((s, r) => s + dot(r, r), 0) / n;
  const components: Vector[] = [];
  const variances: number[] = [];

  for (let c = 0; c < 2; c++) {
    let v = Array.from({ length: d }, (_, k) => Math.sin(k + 1 + c * 7));
    for (let it = 0; it < iterations; it++) {
      // w = Xᵀ X v / n, with earlier components projected out.
      const w = new Array<number>(d).fill(0);
      for (const r of centered) {
        const p = dot(r, v);
        for (let k = 0; k < d; k++) w[k] += (r[k] * p) / n;
      }
      for (const prev of components) {
        const p = dot(w, prev);
        for (let k = 0; k < d; k++) w[k] -= p * prev[k];
      }
      const len = norm(w);
      if (len === 0) break;
      v = w.map((x) => x / len);
    }
    let maxIdx = 0;
    for (let k = 1; k < d; k++) if (Math.abs(v[k]) > Math.abs(v[maxIdx])) maxIdx = k;
    if (v[maxIdx] < 0) v = v.map((x) => -x);
    components.push(v);
    variances.push(centered.reduce((s, r) => s + dot(r, v) ** 2, 0) / n);
  }

  return {
    mean,
    components: [components[0], components[1]],
    explained: [variances[0] / totalVariance, variances[1] / totalVariance],
  };
}

/** Project any vector into the 2D PCA plane. */
export function project(pca: Pca, v: Vector): [number, number] {
  const c = v.map((x, k) => x - pca.mean[k]);
  return [dot(c, pca.components[0]), dot(c, pca.components[1])];
}

/**
 * Flip axis signs so this map points the same way as a reference map.
 * PCA axes have no inherent sign, so without this the clusters would mirror
 * when the user switches chunk sizes.
 */
export function alignPca(pca: Pca, reference: Pca): Pca {
  const components = pca.components.map((c, k) =>
    dot(c, reference.components[k]) < 0 ? c.map((x) => -x) : c,
  ) as [Vector, Vector];
  return { ...pca, components };
}
