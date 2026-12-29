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
import { hitTestSection, isInsidePentagon, mirrorSectionId } from '../symmetry';

describe('geometry constants', () => {
  it('locks print export dimensions to 11x11 inches @ 350 DPI', () => {
    expect(EXPORT_INCHES).toBe(11);
    expect(EXPORT_DPI).toBe(350);
    expect(EXPORT_PX).toBe(3850);
    expect(EXPORT_PDF_PT).toBe(792);
  });
});

describe('reference 4-layer pentagon dissection', () => {
  it('partitions the regular pentagon into 4 balanced mirror-symmetric layers (~25% each)', () => {
    const pentArea = computeRegularPentagonArea();
    let totalArea = 0;

    for (const id of SECTION_IDS) {
      const area = computeLayerArea(id);
      const pct = area / pentArea;
      expect(pct).toBeGreaterThan(0.24);
      expect(pct).toBeLessThan(0.26);
      expect(FUNDAMENTAL_DOMAINS[id].shapes.length).toBeGreaterThanOrEqual(15);
      totalArea += area;
    }

    // Total sum covers the full regular pentagon within 0.5% tolerance.
    expect(Math.abs(totalArea - pentArea) / pentArea).toBeLessThan(0.005);
    // Exact mirror pairs share identical areas.
    expect(computeLayerArea('purple')).toBeCloseTo(computeLayerArea('gold'), 2);
    expect(computeLayerArea('red')).toBeCloseTo(computeLayerArea('teal'), 2);
  });

  it('produces valid evenodd compound SVG path strings', () => {
    for (const id of SECTION_IDS) {
      const d = getSectionSvgPathD(id, 350, 396, 420);
      expect(d.startsWith('M')).toBe(true);
      expect(d.endsWith('Z')).toBe(true);
      expect(d.split('Z').length - 1).toBeGreaterThanOrEqual(FUNDAMENTAL_DOMAINS[id].shapes.length);
    }
  });
});

describe('layer hit-testing and mirror relationships', () => {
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

  it('maps left-right mirror pairs correctly', () => {
    expect(mirrorSectionId('purple')).toBe('gold');
    expect(mirrorSectionId('gold')).toBe('purple');
    expect(mirrorSectionId('red')).toBe('teal');
    expect(mirrorSectionId('teal')).toBe('red');
  });
});
