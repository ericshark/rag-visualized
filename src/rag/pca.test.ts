import { describe, expect, it } from "vitest";
import { alignPca, fitPca, project } from "./pca";

// Points spread mostly along (1,1,0), a little along (1,-1,0), none along z.
const rows = [-3, -1, 0, 1, 3].flatMap((a) => [-0.5, 0.5].map((b) => [a + b, a - b, 0]));

describe("fitPca", () => {
  const pca = fitPca(rows);

  it("finds the main direction first", () => {
    const [c0, c1] = pca.components;
    expect(Math.abs(c0[0])).toBeCloseTo(Math.SQRT1_2, 3);
    expect(Math.abs(c0[1])).toBeCloseTo(Math.SQRT1_2, 3);
    expect(c0[0] * c0[1]).toBeGreaterThan(0);
    expect(c1[0] * c1[1]).toBeLessThan(0);
    expect(pca.explained[0]).toBeGreaterThan(pca.explained[1]);
    expect(pca.explained[0] + pca.explained[1]).toBeCloseTo(1, 5);
  });

  it("projects the mean to the origin", () => {
    const [x, y] = project(pca, pca.mean);
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(0, 9);
  });

  it("alignPca flips mirrored axes to match a reference", () => {
    const mirrored = {
      ...pca,
      components: [pca.components[0].map((v) => -v), pca.components[1]] as typeof pca.components,
    };
    const aligned = alignPca(mirrored, pca);
    expect(aligned.components[0]).toEqual(pca.components[0]);
  });
});
