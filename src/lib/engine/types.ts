import { SECTION_IDS, type PolygonModelId, type SectionId } from '@/lib/geometry/constants';

export interface ImageTransform {
  /** Normalized offset relative to section bounding box width/height. */
  offsetX: number;
  offsetY: number;
  scale: number;
  rotationDeg: number;
}

export const DEFAULT_IMAGE_TRANSFORM: ImageTransform = {
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  rotationDeg: 0,
};

export interface SectionAsset {
  fileName: string;
  objectUrl: string;
  bitmap: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  sourceBlob?: Blob;
}

export interface SectionState {
  asset: SectionAsset | null;
  transform: ImageTransform;
}

export type ViewMode = 'compose' | 'tile';

export type TileLayout = 'interlock' | 'aligned' | 'mirror' | 'turn';

export interface TileSettings {
  /** Pentagon outer diameter (2R) as a fraction of the canvas shorter dimension (0.15 .. 1.0). */
  scale: number;
  layout: TileLayout;
  /** Offset in fractions of one pentagon lattice pitch. */
  offsetX: number;
  offsetY: number;
  /** Horizontal spacing between pentagons (-0.50 = 50% overlap .. +0.50 = wide gap). */
  gapX: number;
  /** Vertical spacing between pentagons (-0.50 = 50% overlap .. +0.50 = wide gap). */
  gapY: number;
  /** When true, Gap X and Gap Y adjust together symmetrically. */
  gapLinked: boolean;
  /** Odd-row horizontal stagger as a fraction of horizontal pitch (-0.50 .. +0.50). */
  rowShift: number;
  /** Odd-column vertical stagger as a fraction of vertical pitch (-0.50 .. +0.50). */
  colShift: number;
  /** Rotation of the pentagon tiling around canvas center (-180 .. 180). */
  rotationDeg: number;
}

export const DEFAULT_TILE_SETTINGS: TileSettings = {
  scale: 0.36,
  layout: 'interlock',
  offsetX: 0,
  offsetY: 0,
  gapX: 0,
  gapY: 0,
  gapLinked: true,
  rowShift: 0,
  colShift: 0,
  rotationDeg: 0,
};

export interface TileAlignPreset {
  id: string;
  label: string;
  patch: Pick<TileSettings, 'gapX' | 'gapY' | 'gapLinked' | 'rowShift' | 'colShift'>;
}

// Derived from regular pentagon golden-ratio geometry (tau = (sqrt(5)-1)/2, apothem a = cos 36°):
//   a - 1 = (tau - 1)/2 ≈ -0.191 (golden-ratio nest)
//   tau - 1 = -tau^2    ≈ -0.382 (base-width overlap)
export const TILE_ALIGN_PRESETS: readonly TileAlignPreset[] = [
  {
    id: 'flush',
    label: 'Flush',
    patch: { gapX: 0, gapY: 0, gapLinked: true, rowShift: 0, colShift: 0 },
  },
  {
    id: 'golden',
    label: 'Golden',
    patch: { gapX: -0.19, gapY: -0.19, gapLinked: true, rowShift: 0, colShift: 0 },
  },
  {
    id: 'drop',
    label: 'Drop',
    patch: { gapX: 0, gapY: 0, gapLinked: true, rowShift: 0.5, colShift: 0 },
  },
  {
    id: 'overlap',
    label: 'Overlap',
    patch: { gapX: -0.38, gapY: -0.25, gapLinked: false, rowShift: 0, colShift: 0 },
  },
  {
    id: 'airy',
    label: 'Airy',
    patch: { gapX: 0.18, gapY: 0.18, gapLinked: true, rowShift: 0, colShift: 0 },
  },
];

export interface StudioState {
  modelId: PolygonModelId;
  sections: Record<SectionId, SectionState>;
  activeSection: SectionId;
  showGuides: boolean;
  backgroundColor: string;
  viewMode: ViewMode;
  tile: TileSettings;
}

function clampUnit(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

/**
 * Safely hydrates saved tiling settings (supports legacy records that only stored `gap`).
 */
export function normalizeTileSettings(raw: unknown): TileSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_TILE_SETTINGS };
  const src = raw as Record<string, unknown>;
  const layout: TileLayout =
    src.layout === 'interlock' ||
    src.layout === 'aligned' ||
    src.layout === 'mirror' ||
    src.layout === 'turn'
      ? src.layout
      : DEFAULT_TILE_SETTINGS.layout;
  const legacyGap = clampUnit(src.gap, DEFAULT_TILE_SETTINGS.gapX, -0.5, 0.5);
  const gapX = src.gapX !== undefined ? clampUnit(src.gapX, legacyGap, -0.5, 0.5) : legacyGap;
  const gapY = src.gapY !== undefined ? clampUnit(src.gapY, legacyGap, -0.5, 0.5) : legacyGap;
  const gapLinked =
    typeof src.gapLinked === 'boolean' ? src.gapLinked : Math.abs(gapX - gapY) < 0.001;

  return {
    scale: clampUnit(src.scale, DEFAULT_TILE_SETTINGS.scale, 0.15, 1.0),
    layout,
    offsetX: clampUnit(src.offsetX, 0, -20, 20),
    offsetY: clampUnit(src.offsetY, 0, -20, 20),
    gapX,
    gapY,
    gapLinked,
    rowShift: clampUnit(src.rowShift, 0, -0.5, 0.5),
    colShift: clampUnit(src.colShift, 0, -0.5, 0.5),
    rotationDeg: clampUnit(src.rotationDeg, 0, -180, 180),
  };
}

export function createInitialStudioState(): StudioState {
  const sections = {} as Record<SectionId, SectionState>;
  for (const id of SECTION_IDS) {
    sections[id] = {
      asset: null,
      transform: { ...DEFAULT_IMAGE_TRANSFORM },
    };
  }
  return {
    modelId: 'pentagon',
    sections,
    activeSection: 'purple',
    showGuides: true,
    backgroundColor: '#0a0b0e',
    viewMode: 'compose',
    tile: { ...DEFAULT_TILE_SETTINGS },
  };
}

export const BACKGROUND_SWATCHES = ['#0a0b0e', '#18181b', '#f5f0e8', '#ffffff'] as const;
