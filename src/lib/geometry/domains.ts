import { SECTION_IDS, type SectionId } from './constants';
import { PENTAGON_LAYER_POLYGONS, type CoordTuple, type PolygonShape } from './pentagonData';

export interface Point2D {
  x: number;
  y: number;
}

export interface BoundingBox2D {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface FundamentalDomain {
  id: SectionId;
  label: string;
  psdName: string;
  color: string;
  accentLight: string;
  hotkey: string;
  /** Compound polygon shapes (outer ring + optional holes) spanning the regular pentagon. */
  shapes: readonly PolygonShape[];
  /** Bounding box used when cover-fitting uploaded artwork across all pieces of this layer. */
  fitBounds: BoundingBox2D;
  /** Maximum radial distance from pentagon center. */
  maxRadius: number;
}

// Regular upright pentagon circumradius = 1.0, vertices at -90°, -18°, 54°, 126°, 198°.
export const PENTAGON_OUTER_VERTICES: readonly Point2D[] = Array.from({ length: 5 }, (_, k) => {
  const rad = ((-90 + k * 72) * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
});

// Vertical center offset to optically center the upright pentagon (bbox y in [-1.0, +0.8090]).
export const PENTAGON_Y_CENTER_OFFSET = (1 - Math.cos((36 * Math.PI) / 180)) / 2; // ≈ 0.0955

export const PENTAGON_BOUNDS: BoundingBox2D = {
  minX: -Math.sin((72 * Math.PI) / 180),
  minY: -1,
  maxX: Math.sin((72 * Math.PI) / 180),
  maxY: Math.cos((36 * Math.PI) / 180),
  width: 2 * Math.sin((72 * Math.PI) / 180),
  height: 1 + Math.cos((36 * Math.PI) / 180),
};

export function computePolygonAreaAbs(pts: readonly CoordTuple[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum) / 2;
}

export function computeLayerArea(sectionId: SectionId): number {
  let total = 0;
  for (const shape of PENTAGON_LAYER_POLYGONS[sectionId]) {
    total += computePolygonAreaAbs(shape.outer);
    for (const hole of shape.holes) {
      total -= computePolygonAreaAbs(hole);
    }
  }
  return total;
}

export function computeRegularPentagonArea(): number {
  return (5 / 2) * Math.sin((2 * Math.PI) / 5);
}

// Colors sampled directly from the reference 4-color pentagonal symmetry diagram.
export const FUNDAMENTAL_DOMAINS: Record<SectionId, FundamentalDomain> = {
  purple: {
    id: 'purple',
    label: 'Purple',
    psdName: 'Purple Layer',
    color: '#5c45aa',
    accentLight: '#a796ff',
    hotkey: '1',
    shapes: PENTAGON_LAYER_POLYGONS.purple,
    fitBounds: PENTAGON_BOUNDS,
    maxRadius: 1.02,
  },
  gold: {
    id: 'gold',
    label: 'Gold',
    psdName: 'Gold Layer',
    color: '#d3922e',
    accentLight: '#ffd076',
    hotkey: '2',
    shapes: PENTAGON_LAYER_POLYGONS.gold,
    fitBounds: PENTAGON_BOUNDS,
    maxRadius: 1.02,
  },
  red: {
    id: 'red',
    label: 'Red',
    psdName: 'Red Layer',
    color: '#c03346',
    accentLight: '#ff7d90',
    hotkey: '3',
    shapes: PENTAGON_LAYER_POLYGONS.red,
    fitBounds: PENTAGON_BOUNDS,
    maxRadius: 1.02,
  },
  teal: {
    id: 'teal',
    label: 'Teal',
    psdName: 'Teal Layer',
    color: '#238174',
    accentLight: '#5ee6d2',
    hotkey: '4',
    shapes: PENTAGON_LAYER_POLYGONS.teal,
    fitBounds: PENTAGON_BOUNDS,
    maxRadius: 1.02,
  },
};

function appendRingToPath2D(path: Path2D, ring: readonly CoordTuple[]): void {
  if (ring.length < 3) return;
  path.moveTo(ring[0][0], ring[0][1]);
  for (let i = 1; i < ring.length; i++) {
    path.lineTo(ring[i][0], ring[i][1]);
  }
  path.closePath();
}

const PATH_CACHE = new Map<SectionId, Path2D>();

/**
 * Returns a cached compound Path2D containing all polygons and interior holes for a layer.
 * Always use with the 'evenodd' fill/clip rule so interior holes stay cleanly cut out.
 */
export function getSectionPath2D(sectionId: SectionId): Path2D {
  const existing = PATH_CACHE.get(sectionId);
  if (existing) return existing;
  const path = new Path2D();
  for (const shape of FUNDAMENTAL_DOMAINS[sectionId].shapes) {
    appendRingToPath2D(path, shape.outer);
    for (const hole of shape.holes) {
      appendRingToPath2D(path, hole);
    }
  }
  PATH_CACHE.set(sectionId, path);
  return path;
}

/**
 * Generates an SVG compound path `d` string with all polygons and holes for vector clipping.
 */
export function getSectionSvgPathD(
  sectionId: SectionId,
  scale: number,
  originX: number,
  originY: number,
): string {
  const subpaths: string[] = [];
  const fmtRing = (ring: readonly CoordTuple[]) => {
    if (ring.length < 3) return '';
    const parts = ring.map(
      ([x, y]) => `${(originX + x * scale).toFixed(2)},${(originY + y * scale).toFixed(2)}`,
    );
    return `M${parts.join('L')}Z`;
  };
  for (const shape of FUNDAMENTAL_DOMAINS[sectionId].shapes) {
    const outer = fmtRing(shape.outer);
    if (outer) subpaths.push(outer);
    for (const hole of shape.holes) {
      const h = fmtRing(hole);
      if (h) subpaths.push(h);
    }
  }
  return subpaths.join(' ');
}

export function getSectionMaxRadius(sectionId: SectionId): number {
  return FUNDAMENTAL_DOMAINS[sectionId].maxRadius;
}

export function isSectionId(value: string): value is SectionId {
  return (SECTION_IDS as readonly string[]).includes(value);
}
