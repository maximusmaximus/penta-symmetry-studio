import { describe, expect, it } from 'vitest';
import {
  EXPORT_DPI,
  EXPORT_INCHES,
  EXPORT_PDF_PT,
  EXPORT_PX,
  SECTION_IDS,
} from '../constants';
import {
  FUNDAMENTAL_DOMAINS,
  WEDGE_OUTER_TRIANGLE,
  computeSignedPolygonArea,
  getSectionSvgPoints,
} from '../domains';
import { D5_TRANSFORMS, foldPointToFundamentalWedge, hitTestSection } from '../symmetry';

describe('geometry constants', () => {
  it('locks print export dimensions to 11x11 inches @ 350 DPI', () => {
    expect(EXPORT_INCHES).toBe(11);
    expect(EXPORT_DPI).toBe(350);
    expect(EXPORT_PX).toBe(3850);
    expect(EXPORT_PDF_PT).toBe(792);
  });
});

describe('fundamental domain polygons', () => {
  it('partitions the 36-degree wedge with exact area sum and consistent winding', () => {
    const outerArea = Math.abs(computeSignedPolygonArea(WEDGE_OUTER_TRIANGLE));
    let sumArea = 0;

    for (const id of SECTION_IDS) {
      const signedArea = computeSignedPolygonArea(FUNDAMENTAL_DOMAINS[id].vertices);
      expect(signedArea).toBeGreaterThan(0);
      sumArea += signedArea;
    }

    expect(Math.abs(sumArea - outerArea)).toBeLessThan(1e-9);
  });

  it('produces valid SVG polygon points strings', () => {
    const pts = getSectionSvgPoints('purple', 396, 396);
    const pairs = pts.split(' ');
    expect(pairs.length).toBe(3);
    for (const pair of pairs) {
      const [x, y] = pair.split(',').map(Number);
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
    }
  });
});

describe('D5 symmetry engine', () => {
  it('contains exactly 10 unique transforms including 72 and 144 degree rotations and reflections', () => {
    expect(D5_TRANSFORMS.length).toBe(10);
    const keys = new Set(D5_TRANSFORMS.map((t) => `${t.rotationDeg}:${t.reflected}`));
    expect(keys.size).toBe(10);
    expect(keys.has('72:false')).toBe(true);
    expect(keys.has('144:false')).toBe(true);
    expect(keys.has('0:true')).toBe(true);
    expect(keys.has('72:true')).toBe(true);
    expect(keys.has('144:true')).toBe(true);
  });

  it('folds rotated and reflected points into the canonical 36-degree wedge', () => {
    const angle = (-72 * Math.PI) / 180;
    const baseX = Math.cos(angle) * 0.5;
    const baseY = Math.sin(angle) * 0.5;

    for (const t of D5_TRANSFORMS) {
      const rx = t.reflected ? -baseX : baseX;
      const ry = baseY;
      const cos = Math.cos(t.rotationRad);
      const sin = Math.sin(t.rotationRad);
      const tx = rx * cos - ry * sin;
      const ty = rx * sin + ry * cos;

      const folded = foldPointToFundamentalWedge(tx, ty);
      expect(folded.x).toBeCloseTo(baseX, 8);
      expect(folded.y).toBeCloseTo(baseY, 8);
    }
  });

  it('hit-tests all 4 regions accurately across symmetry sectors', () => {
    for (const id of SECTION_IDS) {
      const c = FUNDAMENTAL_DOMAINS[id].centroid;
      // Direct canonical wedge centroid
      expect(hitTestSection(c.x, c.y)).toBe(id);

      // Reflected & rotated 144°
      const rx = -c.x;
      const ry = c.y;
      const rad = (144 * Math.PI) / 180;
      const tx = rx * Math.cos(rad) - ry * Math.sin(rad);
      const ty = rx * Math.sin(rad) + ry * Math.cos(rad);
      expect(hitTestSection(tx, ty)).toBe(id);
    }
  });
});
