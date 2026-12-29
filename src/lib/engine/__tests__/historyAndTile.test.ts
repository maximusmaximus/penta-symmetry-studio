import { describe, expect, it } from 'vitest';
import {
  applySnapshot,
  captureSnapshot,
  createHistoryStack,
  findOrphanedAssets,
  pushHistorySnapshot,
  stepRedo,
  stepUndo,
} from '../history';
import {
  SQRT3,
  computeTilePlacements,
  getHexLatticeMetrics,
  getHexVertices,
  getUniqueGuideSegments,
} from '../renderer';
import { createInitialStudioState, type SectionAsset } from '../types';

function mockAsset(name: string): SectionAsset {
  return {
    fileName: name,
    objectUrl: `blob:${name}`,
    bitmap: {} as HTMLImageElement,
    width: 100,
    height: 100,
  };
}

describe('undo/redo history stack', () => {
  it('supports push, undo, redo, and truncates future branch on new edit', () => {
    const s0 = createInitialStudioState();
    let stack = createHistoryStack();

    const s1 = { ...s0, backgroundColor: '#18181b' };
    stack = pushHistorySnapshot(stack, captureSnapshot(s0)).stack;

    const s2 = { ...s1, backgroundColor: '#f5f0e8', tile: { ...s1.tile, gap: 0.12, rotationDeg: 30 } };
    stack = pushHistorySnapshot(stack, captureSnapshot(s1)).stack;

    const u1 = stepUndo(stack, captureSnapshot(s2));
    expect(u1.target?.backgroundColor).toBe('#18181b');
    expect(u1.target?.tile.gap).toBe(0);
    expect(u1.target?.tile.rotationDeg).toBe(0);
    const restored1 = applySnapshot(s2, u1.target!);
    expect(restored1.backgroundColor).toBe('#18181b');

    const r1 = stepRedo(u1.stack, captureSnapshot(restored1));
    expect(r1.target?.backgroundColor).toBe('#f5f0e8');
    expect(r1.target?.tile.gap).toBe(0.12);
    expect(r1.target?.tile.rotationDeg).toBe(30);

    const u2 = stepUndo(stack, captureSnapshot(s2));
    const pushed = pushHistorySnapshot(u2.stack, u2.target!);
    expect(pushed.stack.future.length).toBe(0);
    expect(pushed.evicted.length).toBe(1);
  });

  it('evicts oldest entries beyond maxEntries and detects orphaned assets safely', () => {
    const s0 = createInitialStudioState();
    const assetA = mockAsset('a.png');
    const assetB = mockAsset('b.png');

    const snapA = captureSnapshot({
      ...s0,
      sections: { ...s0.sections, purple: { ...s0.sections.purple, asset: assetA } },
    });
    const snapB = captureSnapshot({
      ...s0,
      sections: { ...s0.sections, purple: { ...s0.sections.purple, asset: assetB } },
    });

    let stack = createHistoryStack();
    stack = pushHistorySnapshot(stack, snapA, 2).stack;
    stack = pushHistorySnapshot(stack, snapB, 2).stack;
    const p3 = pushHistorySnapshot(stack, captureSnapshot(s0), 2);
    stack = p3.stack;

    const orphans = findOrphanedAssets(p3.evicted, captureSnapshot(s0), stack);
    expect(orphans).toEqual([assetA]);
  });
});

describe('hexagonal honeycomb tile placement engine', () => {
  it('generates regular 6-vertex hexagons for both pointy and flat orientations', () => {
    for (const orientation of ['pointy', 'flat'] as const) {
      const verts = getHexVertices(10, -5, 100, orientation);
      expect(verts.length).toBe(6);
      for (const v of verts) {
        expect(Math.hypot(v.x - 10, v.y + 5)).toBeCloseTo(100, 6);
      }
      for (let i = 0; i < 6; i++) {
        const a = verts[i];
        const b = verts[(i + 1) % 6];
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(100, 6);
      }
    }
  });

  it('spaces all 6 hexagonal neighbors equidistantly along every side and scales evenly with gap', () => {
    for (const gap of [0, 0.2]) {
      const settings = {
        scale: 0.3,
        layout: 'hex' as const,
        offsetX: 0,
        offsetY: 0,
        gap,
        rotationDeg: 0,
      };
      const { cellRadius } = getHexLatticeMetrics(1000, settings);
      const expectedDist = SQRT3 * cellRadius;

      const placements = computeTilePlacements(1000, 1000, settings);
      const center = placements.reduce((best, p) => {
        const bd = Math.hypot(best.cx - 500, best.cy - 500);
        const pd = Math.hypot(p.cx - 500, p.cy - 500);
        return pd < bd ? p : best;
      });

      const neighbors = placements
        .filter((p) => p !== center)
        .map((p) => Math.hypot(p.cx - center.cx, p.cy - center.cy))
        .sort((a, b) => a - b)
        .slice(0, 6);

      expect(neighbors.length).toBe(6);
      for (const d of neighbors) {
        expect(d).toBeCloseTo(expectedDist, 5);
      }
    }
  });

  it('covers entire canvas including corners for hex, flat, and mirror layouts', () => {
    const viewports = [
      { w: 1280, h: 720 },
      { w: 390, h: 844 },
      { w: 1000, h: 1000 },
    ];
    for (const { w, h } of viewports) {
      for (const layout of ['hex', 'flat', 'mirror'] as const) {
        const placements = computeTilePlacements(w, h, {
          scale: 0.38,
          layout,
          offsetX: 0.15,
          offsetY: -0.22,
          gap: 0,
          rotationDeg: 0,
        });
        expect(placements.length).toBeGreaterThan(0);

        const apothem = (placements[0].radius * SQRT3) / 2;
        const corners = [
          { x: 0, y: 0 },
          { x: w, y: 0 },
          { x: 0, y: h },
          { x: w, y: h },
        ];
        for (const c of corners) {
          // Every corner lies comfortably within the nearest hexagon center.
          const minDist = Math.min(...placements.map((p) => Math.hypot(c.x - p.cx, c.y - p.cy)));
          expect(minDist).toBeLessThanOrEqual(placements[0].radius + 1);
          expect(apothem).toBeGreaterThan(0);
        }
      }
    }
  });

  it('expands coverage square when rotated and alternates flips in mirror mode', () => {
    const w = 1200;
    const h = 800;
    const diag = Math.hypot(w, h);
    const rotated = computeTilePlacements(w, h, {
      scale: 0.3,
      layout: 'hex',
      offsetX: 0,
      offsetY: 0,
      gap: 0,
      rotationDeg: 35,
    });
    expect(rotated.some((p) => p.cx + p.radius >= diag - 1 && p.cy + p.radius >= diag - 1)).toBe(true);

    const mirror = computeTilePlacements(1000, 1000, {
      scale: 0.35,
      layout: 'mirror',
      offsetX: 0,
      offsetY: 0,
      gap: 0,
      rotationDeg: 0,
    });
    expect(mirror.some((p) => p.flipX && !p.flipY)).toBe(true);
    expect(mirror.some((p) => !p.flipX && p.flipY)).toBe(true);
    expect(mirror.some((p) => p.flipX && p.flipY)).toBe(true);
    expect(mirror.some((p) => !p.flipX && !p.flipY)).toBe(true);
  });

  it('deduplicates shared structural guide segments', () => {
    const segs = getUniqueGuideSegments();
    expect(segs.length).toBe(5);
  });
});
