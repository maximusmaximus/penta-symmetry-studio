import { SECTION_IDS, type SectionId } from './constants';

export interface Point2D {
  x: number;
  y: number;
}

export interface Segment2D {
  a: Point2D;
  b: Point2D;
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
  vertices: readonly Point2D[];
  /** Structural boundaries between distinct sections (excludes internal mirror axes). */
  guideSegments: readonly Segment2D[];
  /** Bounds used when fitting uploaded artwork (capped for outer infinite field). */
  fitBounds: BoundingBox2D;
  /** True mathematical polygon centroid (weighted using fit-capped vertices for outer field). */
  centroid: Point2D;
  /** Maximum radial distance from origin for visible square [-1, 1] viewport / PSD crop. */
  maxRadius: number;
}

// Helper: unit vector at angle measured in degrees clockwise from +X (standard Canvas coordinates).
function unit(angleDeg: number): Point2D {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
}

function scalePt(v: Point2D, s: number): Point2D {
  return { x: v.x * s, y: v.y * s };
}

// Fundamental 36° wedge of the D5 dihedral symmetry group:
//   -90° (vertical up, vertex mirror axis u0)
//   -54° (edge-midpoint mirror axis u1)
const u0 = unit(-90);
const u1 = unit(-54);
const uMid = unit(-72);
const uQ = unit(-68);

const O: Point2D = { x: 0, y: 0 };
const V1 = scalePt(u0, 0.32);
const V2 = scalePt(u0, 0.82);
const V_INF = scalePt(u0, 4.0);

const E1 = scalePt(u1, 0.32 * Math.cos((36 * Math.PI) / 180));
const E3 = scalePt(u1, 1.08);
const E_INF = scalePt(u1, 4.0);

const M = scalePt(uMid, 0.62);
const Q = scalePt(uQ, 0.96);

function computeBounds(pts: readonly Point2D[], clampLimit?: number): BoundingBox2D {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    const x = clampLimit !== undefined ? Math.max(-clampLimit, Math.min(clampLimit, p.x)) : p.x;
    const y = clampLimit !== undefined ? Math.max(-clampLimit, Math.min(clampLimit, p.y)) : p.y;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

function computePolygonCentroid(pts: readonly Point2D[]): Point2D {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const cross = a.x * b.y - b.x * a.y;
    area2 += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(area2) < 1e-12) {
    return { x: 0, y: 0 };
  }
  return { x: cx / (3 * area2), y: cy / (3 * area2) };
}

export function computeSignedPolygonArea(pts: readonly Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

const PURPLE_VERTICES: readonly Point2D[] = [O, V1, E1];
const GOLD_VERTICES: readonly Point2D[] = [V1, V2, M, E1];
const RED_VERTICES: readonly Point2D[] = [E1, M, Q, E3];
const TEAL_VERTICES: readonly Point2D[] = [V2, V_INF, E_INF, E3, Q, M];

const TEAL_FIT_SAMPLE: readonly Point2D[] = [V2, scalePt(u0, 1.42), scalePt(u1, 1.42), E3, Q, M];

export const FUNDAMENTAL_DOMAINS: Record<SectionId, FundamentalDomain> = {
  purple: {
    id: 'purple',
    label: 'Core',
    psdName: 'Purple Core',
    color: '#9333ea',
    accentLight: '#c084fc',
    hotkey: '1',
    vertices: PURPLE_VERTICES,
    guideSegments: [{ a: V1, b: E1 }],
    fitBounds: computeBounds(PURPLE_VERTICES),
    centroid: computePolygonCentroid(PURPLE_VERTICES),
    maxRadius: 0.34,
  },
  gold: {
    id: 'gold',
    label: 'Star',
    psdName: 'Gold Petals',
    color: '#f59e0b',
    accentLight: '#fcd34d',
    hotkey: '2',
    vertices: GOLD_VERTICES,
    guideSegments: [
      { a: V1, b: E1 },
      { a: V2, b: M },
      { a: M, b: E1 },
    ],
    fitBounds: computeBounds(GOLD_VERTICES),
    centroid: computePolygonCentroid(GOLD_VERTICES),
    maxRadius: 0.84,
  },
  red: {
    id: 'red',
    label: 'Shield',
    psdName: 'Red Shields',
    color: '#ef4444',
    accentLight: '#fca5a5',
    hotkey: '3',
    vertices: RED_VERTICES,
    guideSegments: [
      { a: E1, b: M },
      { a: M, b: Q },
      { a: Q, b: E3 },
    ],
    fitBounds: computeBounds(RED_VERTICES),
    centroid: computePolygonCentroid(RED_VERTICES),
    maxRadius: 1.1,
  },
  teal: {
    id: 'teal',
    label: 'Field',
    psdName: 'Teal Field',
    color: '#14b8a6',
    accentLight: '#5eead4',
    hotkey: '4',
    vertices: TEAL_VERTICES,
    guideSegments: [
      { a: V2, b: M },
      { a: M, b: Q },
      { a: Q, b: E3 },
    ],
    fitBounds: computeBounds(TEAL_FIT_SAMPLE, 1.45),
    centroid: computePolygonCentroid(TEAL_FIT_SAMPLE),
    maxRadius: Math.SQRT2,
  },
};

export const WEDGE_OUTER_TRIANGLE: readonly Point2D[] = [O, V_INF, E_INF];

/**
 * Expands a convex/simple polygon outward from each edge by a tiny bleed distance
 * to prevent 0.5px anti-aliasing hairline seams along mirror axes during Canvas rasterization.
 */
function offsetVerticesForBleed(vertices: readonly Point2D[], bleed: number): Point2D[] {
  if (bleed <= 0) return [...vertices];
  const area = computeSignedPolygonArea(vertices);
  const sign = area >= 0 ? 1 : -1;
  const n = vertices.length;
  const result: Point2D[] = [];

  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];

    const e1x = curr.x - prev.x;
    const e1y = curr.y - prev.y;
    const len1 = Math.hypot(e1x, e1y) || 1;
    // Outward unit normal for positive (CW in screen Y-down) winding is (dy, -dx).
    const n1x = (sign * e1y) / len1;
    const n1y = (-sign * e1x) / len1;

    const e2x = next.x - curr.x;
    const e2y = next.y - curr.y;
    const len2 = Math.hypot(e2x, e2y) || 1;
    const n2x = (sign * e2y) / len2;
    const n2y = (-sign * e2x) / len2;

    const denom = 1 + n1x * n2x + n1y * n2y;
    if (denom < 0.08) {
      // Very sharp vertex: fall back to capped normal sum.
      const bx = n1x + n2x;
      const by = n1y + n2y;
      const bl = Math.hypot(bx, by) || 1;
      result.push({
        x: curr.x + (bx / bl) * bleed * 2,
        y: curr.y + (by / bl) * bleed * 2,
      });
    } else {
      const factor = Math.min(3.5, 1 / denom);
      result.push({
        x: curr.x + (n1x + n2x) * bleed * factor,
        y: curr.y + (n1y + n2y) * bleed * factor,
      });
    }
  }
  return result;
}

/**
 * Builds a Path2D in normalized studio coordinates (origin at center, unit radius ≈ half canvas min dim).
 */
export function createSectionPath2D(sectionId: SectionId, bleedEpsilon = 0): Path2D {
  const domain = FUNDAMENTAL_DOMAINS[sectionId];
  const pts = bleedEpsilon > 0 ? offsetVerticesForBleed(domain.vertices, bleedEpsilon) : domain.vertices;
  const path = new Path2D();
  if (pts.length === 0) return path;
  path.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    path.lineTo(pts[i].x, pts[i].y);
  }
  path.closePath();
  return path;
}

/**
 * Formats exact (zero-bleed) polygon vertices for SVG `<polygon points="..." />` / `<clipPath>`.
 */
export function getSectionSvgPoints(sectionId: SectionId, scale: number, centerOffset: number): string {
  const domain = FUNDAMENTAL_DOMAINS[sectionId];
  return domain.vertices
    .map((p) => {
      const sx = centerOffset + p.x * scale;
      const sy = centerOffset + p.y * scale;
      return `${sx.toFixed(3)},${sy.toFixed(3)}`;
    })
    .join(' ');
}

export function getSectionMaxRadius(sectionId: SectionId): number {
  return FUNDAMENTAL_DOMAINS[sectionId].maxRadius;
}

export function isSectionId(value: string): value is SectionId {
  return (SECTION_IDS as readonly string[]).includes(value);
}
