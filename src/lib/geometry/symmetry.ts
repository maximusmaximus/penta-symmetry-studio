import { CONGRUENCE_ROTATION_RAD, SECTION_IDS, type SectionId } from './constants';
import { FUNDAMENTAL_DOMAINS, PENTAGON_OUTER_VERTICES, type Point2D } from './domains';
import {
  ROTATION_PIVOT_LEFT,
  ROTATION_PIVOT_RIGHT,
  type CoordTuple,
  type PolygonShape,
} from './pentagonData';

/**
 * Ray-casting point-in-polygon check for tuple coordinates.
 */
export function pointInRing(x: number, y: number, ring: readonly CoordTuple[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInPolygonShape(x: number, y: number, shape: PolygonShape): boolean {
  if (!pointInRing(x, y, shape.outer)) return false;
  for (const hole of shape.holes) {
    if (pointInRing(x, y, hole)) return false;
  }
  return true;
}

const OUTER_RING: readonly CoordTuple[] = PENTAGON_OUTER_VERTICES.map((p) => [p.x, p.y] as const);

export function isInsidePentagon(normX: number, normY: number): boolean {
  return pointInRing(normX, normY, OUTER_RING);
}

/**
 * Returns which of the 4 reference layers (purple, gold, red, teal) contains
 * normalized pentagon point (normX, normY), or null if outside the pentagon.
 */
export function hitTestSection(normX: number, normY: number): SectionId | null {
  if (!isInsidePentagon(normX, normY)) return null;
  for (const id of SECTION_IDS) {
    for (const shape of FUNDAMENTAL_DOMAINS[id].shapes) {
      if (pointInPolygonShape(normX, normY, shape)) {
        return id;
      }
    }
  }
  return null;
}

/**
 * Exact horizontal left-right mirror helper matching the reference diagram:
 *   purple <-> gold, red <-> teal.
 */
export function mirrorSectionId(id: SectionId): SectionId {
  if (id === 'purple') return 'gold';
  if (id === 'gold') return 'purple';
  if (id === 'red') return 'teal';
  return 'red';
}

export function mirrorPointX(pt: Point2D): Point2D {
  return { x: -pt.x, y: pt.y };
}

/**
 * Exact 4π/5 (144°) rotation congruence from dtq1997/polygon-dissection:
 * - 'cw' around ROTATION_PIVOT_RIGHT maps Red -> Purple (screen y-down coords)
 * - 'ccw' around ROTATION_PIVOT_LEFT maps Teal -> Gold (screen y-down coords)
 */
export function rotatePoint4PiOver5(pt: Point2D, direction: 'cw' | 'ccw'): Point2D {
  const [cx, cy] = direction === 'cw' ? ROTATION_PIVOT_RIGHT : ROTATION_PIVOT_LEFT;
  const angle = direction === 'cw' ? CONGRUENCE_ROTATION_RAD : -CONGRUENCE_ROTATION_RAD;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  return {
    x: cx + cos * dx - sin * dy,
    y: cy + sin * dx + cos * dy,
  };
}
