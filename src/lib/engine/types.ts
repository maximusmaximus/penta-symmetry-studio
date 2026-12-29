import { SECTION_IDS, type SectionId } from '@/lib/geometry/constants';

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

export type TileLayout = 'interlock' | 'aligned' | 'mirror';

export interface TileSettings {
  /** Pentagon outer diameter (2R) as a fraction of the canvas shorter dimension (0.15 .. 1.0). */
  scale: number;
  layout: TileLayout;
  /** Offset in fractions of one pentagon lattice pitch. */
  offsetX: number;
  offsetY: number;
  /** Spacing between pentagons (-0.50 = 50% overlap .. +0.50 = wide gap). */
  gap: number;
  /** Rotation of the pentagon tiling around canvas center (-180 .. 180). */
  rotationDeg: number;
}

export const DEFAULT_TILE_SETTINGS: TileSettings = {
  scale: 0.36,
  layout: 'interlock',
  offsetX: 0,
  offsetY: 0,
  gap: 0,
  rotationDeg: 0,
};

export interface StudioState {
  sections: Record<SectionId, SectionState>;
  activeSection: SectionId;
  showGuides: boolean;
  backgroundColor: string;
  viewMode: ViewMode;
  tile: TileSettings;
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
    sections,
    activeSection: 'purple',
    showGuides: true,
    backgroundColor: '#0a0b0e',
    viewMode: 'compose',
    tile: { ...DEFAULT_TILE_SETTINGS },
  };
}

export const BACKGROUND_SWATCHES = ['#0a0b0e', '#18181b', '#f5f0e8', '#ffffff'] as const;
