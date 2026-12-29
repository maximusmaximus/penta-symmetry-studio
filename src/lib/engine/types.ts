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

export type TileLayout = 'grid' | 'brick' | 'mirror';

export interface TileSettings {
  /** Tile side length as a fraction of the canvas shorter dimension (0.15 .. 1.0). */
  scale: number;
  layout: TileLayout;
  /** Offset in fractions of one tile width/height (-0.5 .. 0.5 normalized visually via wrapping). */
  offsetX: number;
  offsetY: number;
}

export const DEFAULT_TILE_SETTINGS: TileSettings = {
  scale: 0.34,
  layout: 'grid',
  offsetX: 0,
  offsetY: 0,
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
