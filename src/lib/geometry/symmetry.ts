import { HALF_WEDGE_RAD, ROTATION_STEP_DEG, ROTATION_STEP_RAD, SYMMETRY_FOLD, type SectionId } from './constants';
import { FUNDAMENTAL_DOMAINS, type Point2D } from './domains';

export interface SymmetryTransform {
  index: number;
  rotationDeg: number;
  rotationRad: number;
  reflected: boolean;
}

/**
 * All 10 elements of the dihedral symmetry group D5:
 *   - 5 pure rotations (0°, 72°, 144°, 216°, 288°)
 *   - 5 left-right reflections composed with those rotations
 */
export const D5_TRANSFORMS: readonly SymmetryTransform[] = Array.from(
  { length: SYMMETRY_FOLD * 2 },
  (_, i) => {
    const reflected = i >= SYMMETRY_FOLD;
    const step = i % SYMMETRY_FOLD;
    return {
      index: i,
      rotationDeg: step * ROTATION_STEP_DEG,
      rotationRad: step * ROTATION_STEP_RAD,
      reflected,
    };
  },
);

export function applySymmetryTransform(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  transform: SymmetryTransform,
): void {
  if (transform.rotationRad !== 0) {
    ctx.rotate(transform.rotationRad);
  }
  if (transform.reflected) {
    ctx.scale(-1, 1);
  }
}

/**
 * Returns an SVG transform attribute string for a D5 element around (cx, cy).
 */
export function getSvgSymmetryTransform(transform: SymmetryTransform, cx: number, cy: number): string {
  const parts: string[] = [];
  if (transform.rotationDeg !== 0) {
    parts.push(`rotate(${transform.rotationDeg} ${cx} ${cy})`);
  }
  if (transform.reflected) {
    parts.push(`translate(${cx * 2} 0) scale(-1 1)`);
  }
  return parts.join(' ');
}

/**
 * Folds any normalized 2D point (origin at center, -Y up) back into the
 * canonical 36° wedge spanning angles [-90°, -54°] ([-π/2, -π/2 + π/5]).
 */
export function foldPointToFundamentalWedge(x: number, y: number): Point2D {
  const r = Math.hypot(x, y);
  if (r < 1e-12) {
    return { x: 0, y: 0 };
  }
  // Angle measured clockwise from vertical up (0, -1).
  let theta = Math.atan2(y, x) + Math.PI / 2;
  // Normalize into [0, 2π).
  theta = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  // Modulo 72° (2π/5).
  let sector = theta % ROTATION_STEP_RAD;
  // Reflect second half of 72° sector back across the 36° edge-midpoint axis.
  if (sector > HALF_WEDGE_RAD) {
    sector = ROTATION_STEP_RAD - sector;
  }
  const canonicalAngle = sector - Math.PI / 2;
  return {
    x: r * Math.cos(canonicalAngle),
    y: r * Math.sin(canonicalAngle),
  };
}

/**
 * Ray-casting point-in-polygon test.
 */
export function pointInPolygon(pt: Point2D, vertices: readonly Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const xi = vertices[i].x;
    const yi = vertices[i].y;
    const xj = vertices[j].x;
    const yj = vertices[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Determines which fundamental domain owns the normalized canvas coordinate (normX, normY).
 */
export function hitTestSection(normX: number, normY: number): SectionId {
  const folded = foldPointToFundamentalWedge(normX, normY);
  if (pointInPolygon(folded, FUNDAMENTAL_DOMAINS.purple.vertices)) return 'purple';
  if (pointInPolygon(folded, FUNDAMENTAL_DOMAINS.gold.vertices)) return 'gold';
  if (pointInPolygon(folded, FUNDAMENTAL_DOMAINS.red.vertices)) return 'red';
  return 'teal';
}
