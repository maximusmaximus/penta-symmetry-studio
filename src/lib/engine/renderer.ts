import { CONGRUENCE_ROTATION_DEG, RENDER_ORDER, SECTION_IDS, type SectionId } from '@/lib/geometry/constants';
import {
  FUNDAMENTAL_DOMAINS,
  PENTAGON_OUTER_VERTICES,
  PENTAGON_Y_CENTER_OFFSET,
  getSectionPath2D,
} from '@/lib/geometry/domains';
import type { ImageTransform, SectionAsset, StudioState, TileLayout, TileSettings } from './types';

export interface RenderOptions {
  width: number;
  height: number;
  state: StudioState;
  showGuides?: boolean;
  showEmptyTints?: boolean;
  highlightActive?: boolean;
  onlySection?: SectionId;
  skipBackground?: boolean;
  /** Center offset in CSS/pixel coordinates inside the target canvas. */
  originX?: number;
  originY?: number;
  /** Scale factor mapping normalized pentagon circumradius 1.0 to canvas pixels. */
  scale?: number;
}

// Exact regular upright pentagon metrics (circumradius R = 1.0):
export const PENTAGON_APOTHEM = Math.cos((36 * Math.PI) / 180); // 0.809017
export const PENTAGON_WIDTH_NORM = 2 * Math.sin((72 * Math.PI) / 180); // 1.902113
export const PENTAGON_HEIGHT_NORM = 1 + PENTAGON_APOTHEM; // 1.809017
// Parallel slanted side-edge flush offset to an adjacent 180°-inverted pentagon:
export const PENTAGON_EDGE_DX = 2 * PENTAGON_APOTHEM * Math.sin((72 * Math.PI) / 180); // 1.538842
export const PENTAGON_EDGE_DY = 2 * PENTAGON_APOTHEM * Math.cos((72 * Math.PI) / 180); // 0.500000

export const TILE_GAP_MIN = -0.5;
export const TILE_GAP_MAX = 0.5;
export const TILE_SHIFT_MIN = -0.5;
export const TILE_SHIFT_MAX = 0.5;

export function clampTileGap(gap: number): number {
  return Math.max(TILE_GAP_MIN, Math.min(TILE_GAP_MAX, gap));
}

export function clampTileShift(shift: number): number {
  return Math.max(TILE_SHIFT_MIN, Math.min(TILE_SHIFT_MAX, shift));
}

export interface PentagonFrame {
  originX: number;
  originY: number;
  scale: number;
}

/**
 * Computes the optical centered frame for the upright regular pentagon inside any canvas.
 * Shared across viewport canvas rendering, pointer hit-testing, drag math, and high-res export.
 */
export function getPentagonFrame(width: number, height: number, fillRatio = 0.44): PentagonFrame {
  const scale = Math.min(width, height) * fillRatio;
  return {
    originX: width / 2,
    originY: height / 2 + scale * PENTAGON_Y_CENTER_OFFSET,
    scale,
  };
}

export interface TilePlacement {
  /** Center X coordinate in lattice space. */
  cx: number;
  /** Center Y coordinate in lattice space. */
  cy: number;
  /** Circumradius R of the pentagon motif in pixels. */
  radius: number;
  /** True when pentagon is rotated 180° (pointing down) to interlock along parallel slanted edges. */
  inverted: boolean;
  /** Rotation in degrees applied around the pentagon circumcenter (0, 180, or multiples of 144°). */
  angleDeg: number;
  /** True when pentagon is horizontally mirrored (Purple<->Gold, Red<->Teal). */
  flipX: boolean;
}

function getOuterPentagonPath2D(): Path2D {
  const path = new Path2D();
  path.moveTo(PENTAGON_OUTER_VERTICES[0].x, PENTAGON_OUTER_VERTICES[0].y);
  for (let i = 1; i < PENTAGON_OUTER_VERTICES.length; i++) {
    path.lineTo(PENTAGON_OUTER_VERTICES[i].x, PENTAGON_OUTER_VERTICES[i].y);
  }
  path.closePath();
  return path;
}

const OUTER_PENTAGON_PATH = typeof Path2D !== 'undefined' ? getOuterPentagonPath2D() : null;

function drawCoverImage(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  asset: SectionAsset,
  transform: ImageTransform,
  sectionId: SectionId,
): void {
  const bounds = FUNDAMENTAL_DOMAINS[sectionId].fitBounds;
  const cx = bounds.minX + bounds.width / 2;
  const cy = bounds.minY + bounds.height / 2;

  const imgRatio = asset.width / Math.max(1, asset.height);
  const boxRatio = bounds.width / Math.max(1e-6, bounds.height);

  let drawW: number;
  let drawH: number;
  if (imgRatio > boxRatio) {
    drawH = bounds.height;
    drawW = drawH * imgRatio;
  } else {
    drawW = bounds.width;
    drawH = drawW / Math.max(1e-6, imgRatio);
  }

  drawW *= 1.04;
  drawH *= 1.04;

  ctx.save();
  ctx.translate(cx + transform.offsetX * bounds.width, cy + transform.offsetY * bounds.height);
  if (transform.rotationDeg !== 0) {
    ctx.rotate((transform.rotationDeg * Math.PI) / 180);
  }
  const s = Math.max(0.25, transform.scale);
  ctx.scale(s, s);
  ctx.drawImage(asset.bitmap, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

/**
 * Renders one dynamic multi-polygon layer (purple, gold, red, or teal) using evenodd clipping
 * so every shattered piece and interior hole matches the reference diagram accurately.
 */
export function renderSectionPass(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: RenderOptions,
  sectionId: SectionId,
): void {
  const { width, height, state, showEmptyTints = false, highlightActive = false } = options;
  const defaultFrame = getPentagonFrame(width, height, 0.44);
  const originX = options.originX ?? defaultFrame.originX;
  const originY = options.originY ?? defaultFrame.originY;
  const scale = options.scale ?? defaultFrame.scale;

  const section = state.sections[sectionId];
  if (!section.asset && !showEmptyTints) {
    return;
  }

  const domain = FUNDAMENTAL_DOMAINS[sectionId];
  const clipPath = getSectionPath2D(sectionId);
  const isActive = highlightActive && state.activeSection === sectionId;

  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(scale, scale);

  if (section.asset) {
    ctx.fillStyle = domain.color;
    ctx.globalAlpha = 0.08;
    ctx.fill(clipPath, 'evenodd');
    ctx.globalAlpha = 1;

    ctx.clip(clipPath, 'evenodd');
    drawCoverImage(ctx, section.asset, section.transform, sectionId);
  } else if (showEmptyTints) {
    ctx.fillStyle = domain.color;
    ctx.globalAlpha = isActive ? 1 : 0.88;
    ctx.fill(clipPath, 'evenodd');
    ctx.strokeStyle = domain.color;
    ctx.lineWidth = 0.8 / Math.max(1, scale);
    ctx.lineJoin = 'round';
    ctx.stroke(clipPath);
  }

  ctx.restore();
}

export function renderGuidesPass(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: RenderOptions,
): void {
  const { width, height, state, highlightActive = false } = options;
  const defaultFrame = getPentagonFrame(width, height, 0.44);
  const originX = options.originX ?? defaultFrame.originX;
  const originY = options.originY ?? defaultFrame.originY;
  const scale = options.scale ?? defaultFrame.scale;

  const pxLine = 1 / Math.max(1, scale);
  const isLightBg =
    state.backgroundColor.toLowerCase() === '#ffffff' ||
    state.backgroundColor.toLowerCase() === '#f5f0e8';

  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = isLightBg ? 'rgba(15, 23, 42, 0.25)' : 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = pxLine * 0.9;
  for (const id of SECTION_IDS) {
    ctx.stroke(getSectionPath2D(id));
  }

  const outer = OUTER_PENTAGON_PATH ?? getOuterPentagonPath2D();
  ctx.strokeStyle = isLightBg ? 'rgba(15, 23, 42, 0.35)' : 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = pxLine * 1.15;
  ctx.stroke(outer);

  if (highlightActive) {
    const activeDomain = FUNDAMENTAL_DOMAINS[state.activeSection];
    ctx.strokeStyle = activeDomain.accentLight;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = pxLine * 1.9;
    ctx.stroke(getSectionPath2D(state.activeSection));
  }

  ctx.restore();
}

export function renderSymmetryPattern(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: RenderOptions,
): void {
  const { width, height, state, skipBackground = false, onlySection, showGuides = state.showGuides } = options;

  ctx.clearRect(0, 0, width, height);

  if (!skipBackground) {
    ctx.fillStyle = state.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  if (onlySection) {
    renderSectionPass(ctx, options, onlySection);
    return;
  }

  for (const id of RENDER_ORDER) {
    renderSectionPass(ctx, options, id);
  }

  if (showGuides) {
    renderGuidesPass(ctx, options);
  }
}

/**
 * Computes exact lattice pitch and periodicity for all 4 pentagon tiling layouts.
 * Independent gapX / gapY (down to -0.5) pull pentagons closer to overlap cleanly,
 * while rowShift / colShift stagger alternating rows and columns.
 */
export function getPentagonLatticeMetrics(
  minDim: number,
  tileSettings: TileSettings,
): {
  radius: number;
  factorX: number;
  factorY: number;
  dx: number;
  dy: number;
  invShiftY: number;
  rowShiftPx: number;
  colShiftPx: number;
  periodCols: number;
  periodRows: number;
  isInterlocked: boolean;
  isMirror: boolean;
  isTurn: boolean;
} {
  const clampedScale = Math.max(0.15, Math.min(1.0, tileSettings.scale));
  const clampedGapX = clampTileGap(tileSettings.gapX);
  const clampedGapY = clampTileGap(tileSettings.gapY);
  const clampedRowShift = clampTileShift(tileSettings.rowShift);
  const clampedColShift = clampTileShift(tileSettings.colShift);
  const factorX = 1 + clampedGapX; // [0.5 .. 1.5]
  const factorY = 1 + clampedGapY; // [0.5 .. 1.5]
  const radius = Math.max(12, (minDim * clampedScale) / 2);
  const isInterlocked = tileSettings.layout === 'interlock' || tileSettings.layout === 'mirror';
  const isMirror = tileSettings.layout === 'mirror';
  const isTurn = tileSettings.layout === 'turn';

  const dx = (isInterlocked ? PENTAGON_EDGE_DX : PENTAGON_WIDTH_NORM) * radius * factorX;
  const dy = PENTAGON_HEIGHT_NORM * radius * factorY;
  const invShiftY = isInterlocked ? PENTAGON_EDGE_DY * radius * factorY : 0;
  const rowShiftPx = clampedRowShift * dx;
  const colShiftPx = clampedColShift * dy;

  const hasRowShift = Math.abs(clampedRowShift) > 1e-6;
  const hasColShift = Math.abs(clampedColShift) > 1e-6;
  const periodCols = isTurn ? (hasColShift ? 10 : 5) : isInterlocked || hasColShift ? 2 : 1;
  const periodRows = isTurn ? (hasRowShift ? 10 : 5) : isMirror || hasRowShift ? 2 : 1;

  return {
    radius,
    factorX,
    factorY,
    dx,
    dy,
    invShiftY,
    rowShiftPx,
    colShiftPx,
    periodCols,
    periodRows,
    isInterlocked,
    isMirror,
    isTurn,
  };
}

export function getTileCellRotationDeg(
  layout: TileLayout,
  col: number,
  row: number,
): number {
  if (layout === 'interlock' || layout === 'mirror') {
    return Math.abs(col) % 2 === 1 ? 180 : 0;
  }
  if (layout === 'turn') {
    const step = (((col + row) % 5) + 5) % 5;
    return (step * CONGRUENCE_ROTATION_DEG) % 360;
  }
  return 0;
}

export function isInterlockedLayout(layout: TileLayout): boolean {
  return layout === 'interlock' || layout === 'mirror';
}

/**
 * Computes pentagon tiling placements covering [0, width] x [0, height] (or the full rotated
 * diagonal square when rotationDeg != 0). Transparent outside each pentagon so negative gaps
 * produce layered overlapping pentagram patterns.
 */
export function computeTilePlacements(
  width: number,
  height: number,
  tileSettings: TileSettings,
): TilePlacement[] {
  const minDim = Math.max(1, Math.min(width, height));
  const {
    radius,
    dx,
    dy,
    invShiftY,
    rowShiftPx,
    colShiftPx,
    periodCols,
    periodRows,
    isMirror,
  } = getPentagonLatticeMetrics(minDim, tileSettings);

  const periodX = dx * periodCols;
  const periodY = dy * periodRows;

  const rawShiftX = tileSettings.offsetX * dx;
  const rawShiftY = tileSettings.offsetY * dy;
  const shiftX = ((rawShiftX % periodX) + periodX) % periodX;
  const shiftY = ((rawShiftY % periodY) + periodY) % periodY;

  const isRotated = Math.abs(tileSettings.rotationDeg) > 0.001;
  const coverW = isRotated ? Math.hypot(width, height) : width;
  const coverH = isRotated ? Math.hypot(width, height) : height;

  const originX = coverW / 2 + shiftX;
  const originY = coverH / 2 + shiftY;
  const pad = radius * 1.4;

  const minRow = Math.floor((-pad - originY) / dy) - 2;
  const maxRow = Math.ceil((coverH + pad - originY) / dy) + 2;
  const minCol = Math.floor((-pad - originX) / dx) - 2;
  const maxCol = Math.ceil((coverW + pad - originX) / dx) + 2;

  const placements: TilePlacement[] = [];
  for (let row = minRow; row <= maxRow; row++) {
    const isOddRow = Math.abs(row) % 2 === 1;
    const rowBaseY = originY + row * dy;
    const oddRowOffsetX = isOddRow ? rowShiftPx : 0;

    for (let col = minCol; col <= maxCol; col++) {
      const isOddCol = Math.abs(col) % 2 === 1;
      const angleDeg = getTileCellRotationDeg(tileSettings.layout, col, row);
      const inverted = angleDeg === 180;
      const cx = originX + col * dx + oddRowOffsetX;
      const cy = rowBaseY + (isOddCol ? invShiftY + colShiftPx : 0);

      if (cx + radius < -1 || cx - radius > coverW + 1) continue;
      if (cy + radius < -1 || cy - radius > coverH + 1) continue;

      placements.push({
        cx,
        cy,
        radius,
        inverted,
        angleDeg,
        flipX: isMirror && isOddRow,
      });
    }
  }

  return placements;
}

/**
 * Stamps a transparent-backed square pentagon motif canvas (where normalized radius 1.0
 * maps to half the tile surface side) across the computed pentagon lattice.
 */
export function stampTiledSurface(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  tileSurface: CanvasImageSource,
  width: number,
  height: number,
  tileSettings: TileSettings,
  options?: { backgroundColor?: string; showTileBorders?: boolean },
): void {
  ctx.clearRect(0, 0, width, height);
  if (options?.backgroundColor) {
    ctx.fillStyle = options.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }

  const placements = computeTilePlacements(width, height, tileSettings);
  if (placements.length === 0) return;

  const radius = placements[0].radius;
  const isRotated = Math.abs(tileSettings.rotationDeg) > 0.001;
  const coverW = isRotated ? Math.hypot(width, height) : width;
  const coverH = isRotated ? Math.hypot(width, height) : height;

  ctx.save();
  if (isRotated) {
    ctx.translate(width / 2, height / 2);
    ctx.rotate((tileSettings.rotationDeg * Math.PI) / 180);
    ctx.translate(-coverW / 2, -coverH / 2);
  }

  for (const p of placements) {
    ctx.save();
    ctx.translate(p.cx, p.cy);
    if (p.angleDeg !== 0) {
      ctx.rotate((p.angleDeg * Math.PI) / 180);
    }
    if (p.flipX) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(tileSurface, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  }

  if (options?.showTileBorders) {
    const isLightBg =
      options.backgroundColor?.toLowerCase() === '#ffffff' ||
      options.backgroundColor?.toLowerCase() === '#f5f0e8';
    const outer = OUTER_PENTAGON_PATH ?? getOuterPentagonPath2D();
    ctx.strokeStyle = isLightBg ? 'rgba(15,23,42,0.32)' : 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 1 / Math.max(1, radius);
    ctx.lineJoin = 'round';
    for (const p of placements) {
      ctx.save();
      ctx.translate(p.cx, p.cy);
      if (p.angleDeg !== 0) {
        ctx.rotate((p.angleDeg * Math.PI) / 180);
      }
      ctx.scale(radius, radius);
      ctx.stroke(outer);
      ctx.restore();
    }
  }

  ctx.restore();
}
