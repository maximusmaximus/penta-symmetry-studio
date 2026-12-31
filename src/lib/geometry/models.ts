import { MODEL_IDS, type PolygonModelId, type SectionId } from './constants';
import type { BoundingBox2D, Point2D } from './domains';
import type { CoordTuple } from './pentagonData';

export interface PolygonModelMetrics {
  id: PolygonModelId;
  sides: number;
  label: string;
  shortLabel: string;
  /** Display angle label for the (n-1)π/n internal congruence rotation. */
  rotationLabel: string;
  /** Internal congruence rotation in degrees (positive magnitude: 144, 154.2857, 160). */
  turnDeg: number;
  /** Outer circumradius = 1.0 vertices, starting at top apex (0, -1). */
  outerVertices: readonly Point2D[];
  apothem: number;
  widthNorm: number;
  heightNorm: number;
  yCenterOffset: number;
  bounds: BoundingBox2D;
  /** Parallel slanted edge offset to an adjacent 180°-inverted polygon (circumradius R=1). */
  edgeDx: number;
  edgeDy: number;
  /** Optional static JSON model path under public/models/ (undefined = bundled inline). */
  assetPath?: string;
}

export interface LoadedDissectionModel {
  id: PolygonModelId;
  sides: number;
  angleDeg: number;
  pivot: readonly [number, number];
  /** Normalized SVG compound path string for the teal (identity) part (evenodd rule). */
  d: string;
}

function buildRegularPolygonMetrics(params: {
  id: PolygonModelId;
  sides: number;
  label: string;
  shortLabel: string;
  rotationLabel: string;
  assetPath?: string;
}): PolygonModelMetrics {
  const { id, sides, label, shortLabel, rotationLabel, assetPath } = params;
  const apothem = Math.cos(Math.PI / sides);
  const outerVertices: Point2D[] = Array.from({ length: sides }, (_, k) => {
    const rad = -Math.PI / 2 + (2 * Math.PI * k) / sides;
    return { x: Math.cos(rad), y: Math.sin(rad) };
  });

  let minX = Infinity;
  let maxX = -Infinity;
  for (const v of outerVertices) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
  }

  const widthNorm = maxX - minX;
  const heightNorm = 1 + apothem;
  const yCenterOffset = (1 - apothem) / 2;

  // Pick the right-hand edge whose outward normal is closest to horizontal (+x).
  let bestNormalRad = 0;
  let bestAbsAngle = Infinity;
  for (let k = 0; k < sides; k++) {
    const normalRad = -Math.PI / 2 + ((2 * k + 1) * Math.PI) / sides;
    const absAngle = Math.abs(normalRad);
    if (absAngle < bestAbsAngle) {
      bestAbsAngle = absAngle;
      bestNormalRad = normalRad;
    }
  }
  const edgeDx = 2 * apothem * Math.cos(bestNormalRad);
  const edgeDy = 2 * apothem * Math.sin(bestNormalRad);

  return {
    id,
    sides,
    label,
    shortLabel,
    rotationLabel,
    turnDeg: ((sides - 1) * 180) / sides,
    outerVertices,
    apothem,
    widthNorm,
    heightNorm,
    yCenterOffset,
    bounds: {
      minX,
      minY: -1,
      maxX,
      maxY: apothem,
      width: widthNorm,
      height: heightNorm,
    },
    edgeDx,
    edgeDy,
    assetPath,
  };
}

export const POLYGON_MODELS: Record<PolygonModelId, PolygonModelMetrics> = {
  pentagon: buildRegularPolygonMetrics({
    id: 'pentagon',
    sides: 5,
    label: 'Penta',
    shortLabel: '5',
    rotationLabel: '4π/5 (144°)',
  }),
  heptagon: buildRegularPolygonMetrics({
    id: 'heptagon',
    sides: 7,
    label: 'Hepta',
    shortLabel: '7',
    rotationLabel: '6π/7 (154.3°)',
    assetPath: '/models/heptagon.json',
  }),
  nonagon: buildRegularPolygonMetrics({
    id: 'nonagon',
    sides: 9,
    label: 'Nona',
    shortLabel: '9',
    rotationLabel: '8π/9 (160°)',
    assetPath: '/models/nonagon.json',
  }),
};

export function isPolygonModelId(value: unknown): value is PolygonModelId {
  return typeof value === 'string' && (MODEL_IDS as readonly string[]).includes(value);
}

const LOADED_MODELS = new Map<PolygonModelId, LoadedDissectionModel>();
const LOADING_PROMISES = new Map<PolygonModelId, Promise<LoadedDissectionModel>>();
const BASE_PATH_CACHE = new Map<PolygonModelId, Path2D>();
const LAYER_PATH_CACHE = new Map<string, Path2D>();
const PARSED_RINGS_CACHE = new Map<PolygonModelId, readonly (readonly CoordTuple[])[]>();
const OUTER_PATH_CACHE = new Map<PolygonModelId, Path2D>();

export function getPublicAssetUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
  return `${base}${path}`;
}

export function getLoadedDissectionModel(id: PolygonModelId): LoadedDissectionModel | null {
  return LOADED_MODELS.get(id) ?? null;
}

export function isModelReady(id: PolygonModelId): boolean {
  if (id === 'pentagon') return true;
  return LOADED_MODELS.has(id);
}

/**
 * Registers parsed model data directly (used by unit tests or preloaded scripts).
 */
export function registerDissectionModel(model: LoadedDissectionModel): void {
  LOADED_MODELS.set(model.id, model);
  BASE_PATH_CACHE.delete(model.id);
  PARSED_RINGS_CACHE.delete(model.id);
  for (const key of Array.from(LAYER_PATH_CACHE.keys())) {
    if (key.startsWith(`${model.id}:`)) LAYER_PATH_CACHE.delete(key);
  }
}

export async function loadDissectionModel(id: PolygonModelId): Promise<LoadedDissectionModel | null> {
  if (id === 'pentagon') return null;
  const cached = LOADED_MODELS.get(id);
  if (cached) return cached;

  const inflight = LOADING_PROMISES.get(id);
  if (inflight) return inflight;

  const meta = POLYGON_MODELS[id];
  if (!meta.assetPath) return null;

  const url = getPublicAssetUrl(meta.assetPath);
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Failed to load ${meta.label} model (HTTP ${res.status})`);
      const data = (await res.json()) as LoadedDissectionModel;
      registerDissectionModel(data);
      return data;
    })
    .finally(() => {
      LOADING_PROMISES.delete(id);
    });

  LOADING_PROMISES.set(id, promise);
  return promise;
}

export function getModelOuterPath2D(id: PolygonModelId): Path2D {
  const existing = OUTER_PATH_CACHE.get(id);
  if (existing) return existing;
  const verts = POLYGON_MODELS[id].outerVertices;
  const path = new Path2D();
  path.moveTo(verts[0].x, verts[0].y);
  for (let i = 1; i < verts.length; i++) {
    path.lineTo(verts[i].x, verts[i].y);
  }
  path.closePath();
  OUTER_PATH_CACHE.set(id, path);
  return path;
}

/**
 * Returns the SVG transform attribute placing the base (teal) prototype path into one of the
 * 4 congruent layers (matching dtq1997/polygon-dissection heptagon.svg / nonagon.svg):
 * - teal (p0): identity
 * - gold (p1): rotate(angleDeg px py)
 * - red (p2): scale(-1 1)
 * - purple (p3): scale(-1 1) rotate(angleDeg px py)
 */
export function getLoadedLayerTransformAttr(
  model: LoadedDissectionModel,
  sectionId: SectionId,
  originX: number,
  originY: number,
  scale: number,
): string {
  const [px, py] = model.pivot;
  const base = `translate(${originX.toFixed(2)} ${originY.toFixed(2)}) scale(${scale.toFixed(4)})`;
  if (sectionId === 'teal') return base;
  if (sectionId === 'gold') {
    return `${base} rotate(${model.angleDeg.toFixed(6)} ${px.toFixed(6)} ${py.toFixed(6)})`;
  }
  if (sectionId === 'red') {
    return `${base} scale(-1 1)`;
  }
  return `${base} scale(-1 1) rotate(${model.angleDeg.toFixed(6)} ${px.toFixed(6)} ${py.toFixed(6)})`;
}

export function getLoadedSectionPath2D(
  modelId: PolygonModelId,
  sectionId: SectionId,
): Path2D | null {
  const model = LOADED_MODELS.get(modelId);
  if (!model) return null;

  const key = `${modelId}:${sectionId}`;
  const cached = LAYER_PATH_CACHE.get(key);
  if (cached) return cached;

  let basePath = BASE_PATH_CACHE.get(modelId);
  if (!basePath) {
    basePath = new Path2D(model.d);
    BASE_PATH_CACHE.set(modelId, basePath);
  }

  if (sectionId === 'teal') {
    LAYER_PATH_CACHE.set(key, basePath);
    return basePath;
  }

  const [px, py] = model.pivot;
  const m = new DOMMatrix();
  if (sectionId === 'red' || sectionId === 'purple') {
    m.scaleSelf(-1, 1);
  }
  if (sectionId === 'gold' || sectionId === 'purple') {
    m.translateSelf(px, py);
    m.rotateSelf(model.angleDeg);
    m.translateSelf(-px, -py);
  }

  const transformed = new Path2D();
  transformed.addPath(basePath, m);
  LAYER_PATH_CACHE.set(key, transformed);
  return transformed;
}

function parseSvgRings(d: string): readonly (readonly CoordTuple[])[] {
  const rings: CoordTuple[][] = [];
  const subpaths = d.split('Z');
  for (let i = 0; i < subpaths.length; i++) {
    const raw = subpaths[i].trim();
    if (!raw || raw[0] !== 'M') continue;
    const ptsRaw = raw.slice(1).split('L');
    const ring: CoordTuple[] = [];
    for (let j = 0; j < ptsRaw.length; j++) {
      const sep = ptsRaw[j].indexOf(' ');
      if (sep <= 0) continue;
      const x = Number(ptsRaw[j].slice(0, sep));
      const y = Number(ptsRaw[j].slice(sep + 1));
      if (Number.isFinite(x) && Number.isFinite(y)) {
        ring.push([x, y]);
      }
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}

export function getLoadedModelRings(modelId: PolygonModelId): readonly (readonly CoordTuple[])[] | null {
  const cached = PARSED_RINGS_CACHE.get(modelId);
  if (cached) return cached;
  const model = LOADED_MODELS.get(modelId);
  if (!model) return null;
  const parsed = parseSvgRings(model.d);
  PARSED_RINGS_CACHE.set(modelId, parsed);
  return parsed;
}

/**
 * Maps a point in normalized model coordinates back into the teal (identity) prototype frame
 * so a single parsed ring list supports exact evenodd hit-testing for all 4 layers.
 */
export function mapPointToTealPrototype(
  model: LoadedDissectionModel,
  sectionId: SectionId,
  x: number,
  y: number,
): readonly [number, number] {
  let tx = sectionId === 'red' || sectionId === 'purple' ? -x : x;
  let ty = y;
  if (sectionId === 'gold' || sectionId === 'purple') {
    const [px, py] = model.pivot;
    const rad = (-model.angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = tx - px;
    const dy = ty - py;
    tx = px + cos * dx - sin * dy;
    ty = py + sin * dx + cos * dy;
  }
  return [tx, ty];
}
