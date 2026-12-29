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
import { computeTilePlacements, getUniqueGuideSegments } from '../renderer';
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

    const s2 = { ...s1, backgroundColor: '#f5f0e8' };
    stack = pushHistorySnapshot(stack, captureSnapshot(s1)).stack;

    const u1 = stepUndo(stack, captureSnapshot(s2));
    expect(u1.target?.backgroundColor).toBe('#18181b');
    const restored1 = applySnapshot(s2, u1.target!);
    expect(restored1.backgroundColor).toBe('#18181b');

    const r1 = stepRedo(u1.stack, captureSnapshot(restored1));
    expect(r1.target?.backgroundColor).toBe('#f5f0e8');

    // New edit after undo clears future redo history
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
    const p1 = pushHistorySnapshot(stack, snapA, 2);
    stack = p1.stack;
    const p2 = pushHistorySnapshot(stack, snapB, 2);
    stack = p2.stack;
    const p3 = pushHistorySnapshot(stack, captureSnapshot(s0), 2);
    stack = p3.stack;

    // snapA was evicted while snapB remains in past.
    const orphans = findOrphanedAssets(p3.evicted, captureSnapshot(s0), stack);
    expect(orphans).toEqual([assetA]);
  });
});

describe('tile placement engine', () => {
  it('covers entire canvas with zero gaps for grid, brick, and mirror layouts', () => {
    const viewports = [
      { w: 1280, h: 720 },
      { w: 390, h: 844 },
      { w: 1000, h: 1000 },
    ];
    for (const { w, h } of viewports) {
      for (const layout of ['grid', 'brick', 'mirror'] as const) {
        const placements = computeTilePlacements(w, h, {
          scale: 0.34,
          layout,
          offsetX: 0.15,
          offsetY: -0.22,
        });
        expect(placements.length).toBeGreaterThan(0);

        // Verify all 4 viewport corners lie inside at least one placed tile.
        const corners = [
          { x: 0, y: 0 },
          { x: w, y: 0 },
          { x: 0, y: h },
          { x: w, y: h },
        ];
        for (const c of corners) {
          const covered = placements.some(
            (p) => c.x >= p.x - 0.5 && c.x <= p.x + p.size + 0.5 && c.y >= p.y - 0.5 && c.y <= p.y + p.size + 0.5,
          );
          expect(covered).toBe(true);
        }
      }
    }
  });

  it('alternates mirror flips in mirror mode', () => {
    const placements = computeTilePlacements(1000, 1000, {
      scale: 0.35,
      layout: 'mirror',
      offsetX: 0,
      offsetY: 0,
    });
    expect(placements.some((p) => p.flipX && !p.flipY)).toBe(true);
    expect(placements.some((p) => !p.flipX && p.flipY)).toBe(true);
    expect(placements.some((p) => p.flipX && p.flipY)).toBe(true);
    expect(placements.some((p) => !p.flipX && !p.flipY)).toBe(true);
  });

  it('deduplicates shared structural guide segments', () => {
    const segs = getUniqueGuideSegments();
    expect(segs.length).toBe(5);
  });
});
