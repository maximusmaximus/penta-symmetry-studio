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
  computeLayerArea,
  computeRegularPentagonArea,
  getSectionSvgPathD,
} from '../domains';
import { POLYGON_MODELS, mapPointToTealPrototype, registerDissectionModel } from '../models';
import { hitTestSection, isInsidePentagon, isInsidePolygonModel, mirrorSectionId, rotatePoint4PiOver5 } from '../symmetry';

describe('geometry constants', () => {
  it('locks print export dimensions to 11x11 inches @ 350 DPI', () => {
    expect(EXPORT_INCHES).toBe(11);
    expect(EXPORT_DPI).toBe(350);
    expect(EXPORT_PX).toBe(3850);
    expect(EXPORT_PDF_PT).toBe(792);
  });
});

describe('dtq1997/polygon-dissection 4-part exact pentagon model', () => {
  it('partitions the regular pentagon into 4 exact congruent layers (25.00% each)', () => {
    const pentArea = computeRegularPentagonArea();
    let totalArea = 0;

    for (const id of SECTION_IDS) {
      const area = computeLayerArea(id);
      const pct = area / pentArea;
      expect(pct).toBeCloseTo(0.25, 4);
      expect(FUNDAMENTAL_DOMAINS[id].shapes.length).toBe(28);
      totalArea += area;
    }

    // Total sum matches the exact regular pentagon area to < 0.001%.
    expect(Math.abs(totalArea - pentArea) / pentArea).toBeLessThan(0.00001);
    // Exact congruent parts share identical areas.
    expect(computeLayerArea('purple')).toBeCloseTo(computeLayerArea('gold'), 6);
    expect(computeLayerArea('red')).toBeCloseTo(computeLayerArea('teal'), 6);
    expect(computeLayerArea('red')).toBeCloseTo(computeLayerArea('purple'), 6);
  });

  it('produces valid evenodd compound SVG path strings', () => {
    for (const id of SECTION_IDS) {
      const d = getSectionSvgPathD(id, 350, 396, 420);
      expect(d.startsWith('M')).toBe(true);
      expect(d.endsWith('Z')).toBe(true);
      expect(d.split('Z').length - 1).toBe(30); // 28 outer rings + 2 holes
    }
  });
});

describe('layer hit-testing and exact isometry relationships', () => {
  it('returns null outside the pentagon and hits all 4 layers accurately inside', () => {
    expect(isInsidePentagon(1.5, 1.5)).toBe(false);
    expect(hitTestSection(1.5, 1.5)).toBeNull();
    expect(hitTestSection(0, -1.2)).toBeNull();

    // Sample known interior coordinates (from left-right mirror halves near top/bottom outer edges)
    expect(hitTestSection(-0.12, -0.78)).toBe('purple');
    expect(hitTestSection(0.12, -0.78)).toBe('gold');
    expect(hitTestSection(-0.15, 0.72)).toBe('red');
    expect(hitTestSection(0.15, 0.72)).toBe('teal');
  });

  it('maps left-right mirror pairs and 4π/5 rotational congruence accurately', () => {
    expect(mirrorSectionId('purple')).toBe('gold');
    expect(mirrorSectionId('gold')).toBe('purple');
    expect(mirrorSectionId('red')).toBe('teal');
    expect(mirrorSectionId('teal')).toBe('red');

    // Exact 4π/5 rotation maps Red sample -> Purple and Teal sample -> Gold.
    const purplePt = rotatePoint4PiOver5({ x: -0.15, y: 0.72 }, 'cw');
    expect(hitTestSection(purplePt.x, purplePt.y)).toBe('purple');
    const goldPt = rotatePoint4PiOver5({ x: 0.15, y: 0.72 }, 'ccw');
    expect(hitTestSection(goldPt.x, goldPt.y)).toBe('gold');
  });

  it('computes exact flush metrics and layer inverse mapping for heptagon (7) and nonagon (9)', () => {
    for (const [id, sides] of [['heptagon', 7], ['nonagon', 9]] as const) {
      const m = POLYGON_MODELS[id];
      expect(m.sides).toBe(sides);
      expect(Math.hypot(m.edgeDx, m.edgeDy)).toBeCloseTo(2 * m.apothem, 6);
      expect(isInsidePolygonModel(0, 0, id)).toBe(true);
      expect(isInsidePolygonModel(1.5, 0, id)).toBe(false);
    }

    const fakeModel = {
      id: 'heptagon' as const,
      sides: 7,
      angleDeg: -154.285714,
      pivot: [-0.1084709, -0.0247578] as const,
      d: 'M0.25 0.25L0.45 0.25L0.45 0.45L0.25 0.45Z',
    };
    registerDissectionModel(fakeModel);
    expect(mapPointToTealPrototype(fakeModel, 'teal', 0.1, 0.2)).toEqual([0.1, 0.2]);
    expect(mapPointToTealPrototype(fakeModel, 'red', -0.1, 0.2)).toEqual([0.1, 0.2]);
    expect(hitTestSection(0.35, 0.35, 'heptagon')).toBe('teal');
    expect(hitTestSection(-0.35, 0.35, 'heptagon')).toBe('red');
  });
});
