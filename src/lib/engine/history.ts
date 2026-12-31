import { SECTION_IDS, type PolygonModelId } from '@/lib/geometry/constants';
import type { SectionAsset, SectionState, StudioState, TileSettings } from './types';

/**
 * Snapshot of undoable artwork, model & tiling properties (excludes UI-only fields like viewMode).
 */
export interface HistorySnapshot {
  modelId: PolygonModelId;
  sections: Record<(typeof SECTION_IDS)[number], SectionState>;
  backgroundColor: string;
  tile: TileSettings;
}

export interface HistoryStack {
  past: HistorySnapshot[];
  future: HistorySnapshot[];
}

export const MAX_HISTORY_ENTRIES = 30;

export function createHistoryStack(): HistoryStack {
  return { past: [], future: [] };
}

export function captureSnapshot(state: StudioState): HistorySnapshot {
  const sections = {} as HistorySnapshot['sections'];
  for (const id of SECTION_IDS) {
    sections[id] = {
      asset: state.sections[id].asset,
      transform: { ...state.sections[id].transform },
    };
  }
  return {
    modelId: state.modelId,
    sections,
    backgroundColor: state.backgroundColor,
    tile: { ...state.tile },
  };
}

export function applySnapshot(state: StudioState, snapshot: HistorySnapshot): StudioState {
  const sections = {} as StudioState['sections'];
  for (const id of SECTION_IDS) {
    sections[id] = {
      asset: snapshot.sections[id].asset,
      transform: { ...snapshot.sections[id].transform },
    };
  }
  return {
    ...state,
    modelId: snapshot.modelId,
    sections,
    backgroundColor: snapshot.backgroundColor,
    tile: { ...snapshot.tile },
  };
}

export function snapshotsEqual(a: HistorySnapshot, b: HistorySnapshot): boolean {
  if (a.modelId !== b.modelId) return false;
  if (a.backgroundColor !== b.backgroundColor) return false;
  if (
    a.tile.scale !== b.tile.scale ||
    a.tile.layout !== b.tile.layout ||
    a.tile.offsetX !== b.tile.offsetX ||
    a.tile.offsetY !== b.tile.offsetY ||
    a.tile.gapX !== b.tile.gapX ||
    a.tile.gapY !== b.tile.gapY ||
    a.tile.gapLinked !== b.tile.gapLinked ||
    a.tile.rowShift !== b.tile.rowShift ||
    a.tile.colShift !== b.tile.colShift ||
    a.tile.rotationDeg !== b.tile.rotationDeg
  ) {
    return false;
  }
  for (const id of SECTION_IDS) {
    const sa = a.sections[id];
    const sb = b.sections[id];
    if (sa.asset !== sb.asset) return false;
    if (
      sa.transform.offsetX !== sb.transform.offsetX ||
      sa.transform.offsetY !== sb.transform.offsetY ||
      sa.transform.scale !== sb.transform.scale ||
      sa.transform.rotationDeg !== sb.transform.rotationDeg
    ) {
      return false;
    }
  }
  return true;
}

export function pushHistorySnapshot(
  stack: HistoryStack,
  previousSnapshot: HistorySnapshot,
  maxEntries = MAX_HISTORY_ENTRIES,
): { stack: HistoryStack; evicted: HistorySnapshot[] } {
  const prevTop = stack.past[stack.past.length - 1];
  const nextPast =
    prevTop && snapshotsEqual(prevTop, previousSnapshot)
      ? [...stack.past]
      : [...stack.past, previousSnapshot];

  const evicted: HistorySnapshot[] = [...stack.future];
  while (nextPast.length > maxEntries) {
    const dropped = nextPast.shift();
    if (dropped) evicted.push(dropped);
  }

  return {
    stack: { past: nextPast, future: [] },
    evicted,
  };
}

export function stepUndo(
  stack: HistoryStack,
  currentSnapshot: HistorySnapshot,
): { stack: HistoryStack; target: HistorySnapshot | null } {
  if (stack.past.length === 0) {
    return { stack, target: null };
  }
  const past = stack.past.slice(0, -1);
  const target = stack.past[stack.past.length - 1];
  const future = [currentSnapshot, ...stack.future];
  return { stack: { past, future }, target };
}

export function stepRedo(
  stack: HistoryStack,
  currentSnapshot: HistorySnapshot,
): { stack: HistoryStack; target: HistorySnapshot | null } {
  if (stack.future.length === 0) {
    return { stack, target: null };
  }
  const [target, ...future] = stack.future;
  const past = [...stack.past, currentSnapshot];
  return { stack: { past, future }, target };
}

export function collectSnapshotAssets(snapshots: readonly HistorySnapshot[]): Set<SectionAsset> {
  const set = new Set<SectionAsset>();
  for (const snap of snapshots) {
    for (const id of SECTION_IDS) {
      const asset = snap.sections[id].asset;
      if (asset) set.add(asset);
    }
  }
  return set;
}

/**
 * Returns assets present in evicted snapshots that are no longer referenced by
 * the live state or remaining undo/redo stack, safe to close/revoke.
 */
export function findOrphanedAssets(
  evicted: readonly HistorySnapshot[],
  liveSnapshot: HistorySnapshot,
  remainingStack: HistoryStack,
): SectionAsset[] {
  const active = collectSnapshotAssets([liveSnapshot, ...remainingStack.past, ...remainingStack.future]);
  const orphaned = new Set<SectionAsset>();
  for (const snap of evicted) {
    for (const id of SECTION_IDS) {
      const asset = snap.sections[id].asset;
      if (asset && !active.has(asset)) {
        orphaned.add(asset);
      }
    }
  }
  return Array.from(orphaned);
}
