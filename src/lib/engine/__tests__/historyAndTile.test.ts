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
  PENTAGON_APOTHEM,
  clampTileGap,
  computeTilePlacements,
  getPentagonLatticeMetrics,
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

    const s2 = { ...s1, backgroundColor: '#f5f0e8', tile: { ...s1.tile, gap: -0.25, rotationDeg: 30 } };
    stack = pushHistorySnapshot(stack, captureSnapshot(s1)).stack;

    const u1 = stepUndo(stack, captureSnapshot(s2));
    expect(u1.target?.backgroundColor).toBe('#18181b');
    expect(u1.target?.tile.gap).toBe(0);
    expect(u1.target?.tile.rotationDeg).toBe(0);
    const restored1 = applySnapshot(s2, u1.target!);
    expect(restored1.backgroundColor).toBe('#18181b');

    const r1 = stepRedo(u1.stack, captureSnapshot(restored1));
    expect(r1.target?.backgroundColor).toBe('#f5f0e8');
    expect(r1.target?.tile.gap).toBe(-0.25);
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

describe('pentagon interlocking lattice engine', () => {
  it('places adjacent upright and inverted pentagons flush along parallel slanted edges at gap=0', () => {
    const metrics = getPentagonLatticeMetrics(1000, {
      scale: 0.4,
      layout: 'interlock',
      offsetX: 0,
      offsetY: 0,
      gap: 0,
      rotationDeg: 0,
    });
    // Exact center-to-center distance between touching parallel edges is 2 * apothem = φ * R.
    expect(Math.hypot(metrics.dx, metrics.invShiftY)).toBeCloseTo(2 * PENTAGON_APOTHEM * metrics.radius, 5);
  });

  it('supports negative gap overlap safely down to -50% and clamps extremes', () => {
    expect(clampTileGap(-0.9)).toBe(-0.5);
    expect(clampTileGap(1.2)).toBe(0.5);

    const zero = getPentagonLatticeMetrics(1000, {
      scale: 0.4,
      layout: 'interlock',
      offsetX: 0,
      offsetY: 0,
      gap: 0,
      rotationDeg: 0,
    });
    const overlapped = getPentagonLatticeMetrics(1000, {
      scale: 0.4,
      layout: 'interlock',
      offsetX: 0,
      offsetY: 0,
      gap: -0.35,
      rotationDeg: 0,
    });
    expect(overlapped.dx).toBeCloseTo(zero.dx * 0.65, 5);
    expect(overlapped.dy).toBeCloseTo(zero.dy * 0.65, 5);
    // Neighbor centers sit closer than 2 * apothem, confirming real pentagon overlap.
    expect(Math.hypot(overlapped.dx, overlapped.invShiftY)).toBeLessThan(2 * PENTAGON_APOTHEM * overlapped.radius);
  });

  it('covers entire canvas cleanly for interlock, aligned, and mirror layouts', () => {
    const viewports = [
      { w: 1280, h: 720 },
      { w: 390, h: 844 },
      { w: 1000, h: 1000 },
    ];
    for (const { w, h } of viewports) {
      for (const layout of ['interlock', 'aligned', 'mirror'] as const) {
        const placements = computeTilePlacements(w, h, {
          scale: 0.36,
          layout,
          offsetX: 0.15,
          offsetY: -0.22,
          gap: -0.15,
          rotationDeg: 0,
        });
        expect(placements.length).toBeGreaterThan(0);

        const corners = [
          { x: 0, y: 0 },
          { x: w, y: 0 },
          { x: 0, y: h },
          { x: w, y: h },
        ];
        for (const c of corners) {
          const minDist = Math.min(...placements.map((p) => Math.hypot(c.x - p.cx, c.y - p.cy)));
          expect(minDist).toBeLessThanOrEqual(placements[0].radius * 1.15);
        }
      }
    }
  });

  it('alternates inverted pentagons in interlock and mirror flipX in mirror mode', () => {
    const interlock = computeTilePlacements(1000, 1000, {
      scale: 0.36,
      layout: 'interlock',
      offsetX: 0,
      offsetY: 0,
      gap: 0,
      rotationDeg: 0,
    });
    expect(interlock.some((p) => p.inverted)).toBe(true);
    expect(interlock.some((p) => !p.inverted)).toBe(true);

    const aligned = computeTilePlacements(1000, 1000, {
      scale: 0.36,
      layout: 'aligned',
      offsetX: 0,
      offsetY: 0,
      gap: 0,
      rotationDeg: 0,
    });
    expect(aligned.every((p) => !p.inverted)).toBe(true);

    const mirror = computeTilePlacements(1000, 1000, {
      scale: 0.36,
      layout: 'mirror',
      offsetX: 0,
      offsetY: 0,
      gap: 0,
      rotationDeg: 0,
    });
    expect(mirror.some((p) => p.flipX)).toBe(true);
    expect(mirror.some((p) => !p.flipX)).toBe(true);
    expect(mirror.some((p) => p.inverted)).toBe(true);
  });
});
