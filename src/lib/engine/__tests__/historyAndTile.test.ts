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
  clampTileShift,
  computeTilePlacements,
  getPentagonLatticeMetrics,
  getTileCellRotationDeg,
} from '../renderer';
import { DEFAULT_TILE_SETTINGS, createInitialStudioState, normalizeTileSettings, type SectionAsset } from '../types';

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

    const s2 = {
      ...s1,
      backgroundColor: '#f5f0e8',
      tile: {
        ...s1.tile,
        gapX: -0.25,
        gapY: 0.1,
        gapLinked: false,
        rowShift: 0.5,
        colShift: -0.15,
        rotationDeg: 30,
      },
    };
    stack = pushHistorySnapshot(stack, captureSnapshot(s1)).stack;

    const u1 = stepUndo(stack, captureSnapshot(s2));
    expect(u1.target?.backgroundColor).toBe('#18181b');
    expect(u1.target?.tile.gapX).toBe(0);
    expect(u1.target?.tile.gapY).toBe(0);
    expect(u1.target?.tile.gapLinked).toBe(true);
    expect(u1.target?.tile.rowShift).toBe(0);
    expect(u1.target?.tile.colShift).toBe(0);
    expect(u1.target?.tile.rotationDeg).toBe(0);
    const restored1 = applySnapshot(s2, u1.target!);
    expect(restored1.backgroundColor).toBe('#18181b');

    const r1 = stepRedo(u1.stack, captureSnapshot(restored1));
    expect(r1.target?.backgroundColor).toBe('#f5f0e8');
    expect(r1.target?.tile.gapX).toBe(-0.25);
    expect(r1.target?.tile.gapY).toBe(0.1);
    expect(r1.target?.tile.gapLinked).toBe(false);
    expect(r1.target?.tile.rowShift).toBe(0.5);
    expect(r1.target?.tile.colShift).toBe(-0.15);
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

  it('tracks polygon modelId switches cleanly across undo and redo', () => {
    const s0 = createInitialStudioState();
    const s1 = { ...s0, modelId: 'heptagon' as const };
    const stack = pushHistorySnapshot(createHistoryStack(), captureSnapshot(s0)).stack;
    const u = stepUndo(stack, captureSnapshot(s1));
    expect(u.target?.modelId).toBe('pentagon');
    const r = stepRedo(u.stack, u.target!);
    expect(r.target?.modelId).toBe('heptagon');
  });

  it('normalizes legacy saved tile settings safely (gap -> gapX/gapY)', () => {
    const legacy = normalizeTileSettings({ scale: 0.45, layout: 'mirror', gap: -0.25, rotationDeg: 18 });
    expect(legacy.gapX).toBe(-0.25);
    expect(legacy.gapY).toBe(-0.25);
    expect(legacy.gapLinked).toBe(true);
    expect(legacy.rowShift).toBe(0);
    expect(legacy.colShift).toBe(0);
    expect(legacy.layout).toBe('mirror');
    expect(legacy.rotationDeg).toBe(18);
  });
});

describe('pentagon interlocking lattice engine', () => {
  it('places adjacent upright and inverted pentagons flush along parallel slanted edges at gap=0', () => {
    const metrics = getPentagonLatticeMetrics(1000, {
      ...DEFAULT_TILE_SETTINGS,
      scale: 0.4,
      layout: 'interlock',
    });
    // Exact center-to-center distance between touching parallel edges is 2 * apothem = φ * R.
    expect(Math.hypot(metrics.dx, metrics.invShiftY)).toBeCloseTo(2 * PENTAGON_APOTHEM * metrics.radius, 5);
  });

  it('supports independent negative gap X/Y overlap safely down to -50% and clamps extremes', () => {
    expect(clampTileGap(-0.9)).toBe(-0.5);
    expect(clampTileGap(1.2)).toBe(0.5);
    expect(clampTileShift(-0.9)).toBe(-0.5);
    expect(clampTileShift(0.9)).toBe(0.5);

    const zero = getPentagonLatticeMetrics(1000, {
      ...DEFAULT_TILE_SETTINGS,
      scale: 0.4,
      layout: 'interlock',
    });
    const overlapped = getPentagonLatticeMetrics(1000, {
      ...DEFAULT_TILE_SETTINGS,
      scale: 0.4,
      layout: 'interlock',
      gapX: -0.35,
      gapY: -0.15,
      gapLinked: false,
    });
    expect(overlapped.dx).toBeCloseTo(zero.dx * 0.65, 5);
    expect(overlapped.dy).toBeCloseTo(zero.dy * 0.85, 5);
    // Neighbor centers sit closer than 2 * apothem, confirming real pentagon overlap.
    expect(Math.hypot(overlapped.dx, overlapped.invShiftY)).toBeLessThan(2 * PENTAGON_APOTHEM * overlapped.radius);
  });

  it('covers entire canvas cleanly for interlock, aligned, mirror, and turn (4π/5) layouts', () => {
    const viewports = [
      { w: 1280, h: 720 },
      { w: 390, h: 844 },
      { w: 1000, h: 1000 },
    ];
    for (const { w, h } of viewports) {
      for (const layout of ['interlock', 'aligned', 'mirror', 'turn'] as const) {
        const placements = computeTilePlacements(w, h, {
          ...DEFAULT_TILE_SETTINGS,
          scale: 0.36,
          layout,
          offsetX: 0.15,
          offsetY: -0.22,
          gapX: -0.15,
          gapY: -0.15,
          rowShift: layout === 'aligned' ? 0.5 : 0.1,
          colShift: 0.1,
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
          expect(minDist).toBeLessThanOrEqual(placements[0].radius * 1.25);
        }
      }
    }
  });

  it('alternates inverted, mirror flipX, and 144° (4π/5) turn rotations accurately', () => {
    const interlock = computeTilePlacements(1000, 1000, {
      ...DEFAULT_TILE_SETTINGS,
      layout: 'interlock',
    });
    expect(interlock.some((p) => p.inverted)).toBe(true);
    expect(interlock.some((p) => !p.inverted)).toBe(true);

    const aligned = computeTilePlacements(1000, 1000, {
      ...DEFAULT_TILE_SETTINGS,
      layout: 'aligned',
    });
    expect(aligned.every((p) => p.angleDeg === 0)).toBe(true);

    const mirror = computeTilePlacements(1000, 1000, {
      ...DEFAULT_TILE_SETTINGS,
      layout: 'mirror',
    });
    expect(mirror.some((p) => p.flipX)).toBe(true);
    expect(mirror.some((p) => !p.flipX)).toBe(true);
    expect(mirror.some((p) => p.inverted)).toBe(true);

    const turn = computeTilePlacements(1000, 1000, {
      ...DEFAULT_TILE_SETTINGS,
      layout: 'turn',
    });
    const angles = new Set(turn.map((p) => p.angleDeg));
    expect(angles.has(0)).toBe(true);
    expect(angles.has(144)).toBe(true);
    expect(angles.has(288)).toBe(true);
    expect(angles.has(72)).toBe(true);
    expect(angles.has(216)).toBe(true);
    expect(getTileCellRotationDeg('turn', 1, 0)).toBe(144);
    expect(getTileCellRotationDeg('turn', -1, 0)).toBe(216);

    const turnPeriod = getPentagonLatticeMetrics(1000, {
      ...DEFAULT_TILE_SETTINGS,
      layout: 'turn',
    });
    expect(turnPeriod.periodCols).toBe(5);
    expect(turnPeriod.periodRows).toBe(5);
    const turnShiftedPeriod = getPentagonLatticeMetrics(1000, {
      ...DEFAULT_TILE_SETTINGS,
      layout: 'turn',
      rowShift: 0.5,
      colShift: 0.25,
    });
    expect(turnShiftedPeriod.periodCols).toBe(10);
    expect(turnShiftedPeriod.periodRows).toBe(10);
  });
});
