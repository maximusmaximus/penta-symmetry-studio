import { RENDER_ORDER, SECTION_IDS, type SectionId } from '@/lib/geometry/constants';
import {
  FUNDAMENTAL_DOMAINS,
  PENTAGON_OUTER_VERTICES,
  PENTAGON_Y_CENTER_OFFSET,
  getSectionPath2D,
} from '@/lib/geometry/domains';
import type { Point2D } from '@/lib/geometry/domains';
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

/**
 * Radial padding factor ensuring the entire upright regular pentagon (r = 1.0,
 * side corners r*cos(12°)=0.978) sits cleanly inside all 6 flat hexagon sides (apothem=0.866*R).
 */
export const HEX_MOTIF_FIT = 1.18;

export const SQRT3 = Math.sqrt(3);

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
  cx: number;
  cy: number;
  radius: number;
  orientation: 'pointy' | 'flat';
  flipX: boolean;
  flipY: boolean;
}

export function getHexOrientation(layout: TileLayout): 'pointy' | 'flat' {
  return layout === 'flat' ? 'flat' : 'pointy';
}

export function getHexVertices(
  cx: number,
  cy: number,
  radius: number,
  orientation: 'pointy' | 'flat',
): Point2D[] {
  const startDeg = orientation === 'pointy' ? -90 : 0;
  const pts: Point2D[] = [];
  for (let i = 0; i < 6; i++) {
    const rad = ((startDeg + i * 60) * Math.PI) / 180;
    pts.push({
      x: cx + Math.cos(rad) * radius,
      y: cy + Math.sin(rad) * radius,
    });
  }
  return pts;
}

function createHexPath2D(radius: number, orientation: 'pointy' | 'flat'): Path2D {
  const pts = getHexVertices(0, 0, radius, orientation);
  const path = new Path2D();
  path.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    path.lineTo(pts[i].x, pts[i].y);
  }
  path.closePath();
  return path;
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
    // Sub-pixel backing fill matching the layer color closes anti-aliasing hairlines along shared edges.
    ctx.fillStyle = domain.color;
    ctx.globalAlpha = 0.08;
    ctx.fill(clipPath, 'evenodd');
    ctx.globalAlpha = 1;

    ctx.clip(clipPath, 'evenodd');
    drawCoverImage(ctx, section.asset, section.transform, sectionId);
  } else if (showEmptyTints) {
    ctx.fillStyle = domain.color;
    ctx.globalAlpha = isActive ? 1 : 0.86;
    ctx.fill(clipPath, 'evenodd');
    // Subtle matching hairline stroke closes 0.5px AA seams between adjacent empty shards.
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

  // Crisp subtle white/slate cutlines echoing the original diagram.
  ctx.strokeStyle = isLightBg ? 'rgba(15, 23, 42, 0.25)' : 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = pxLine * 0.9;
  for (const id of SECTION_IDS) {
    ctx.stroke(getSectionPath2D(id));
  }

  // Outer pentagon crisp perimeter stroke.
  const outer = OUTER_PENTAGON_PATH ?? getOuterPentagonPath2D();
  ctx.strokeStyle = isLightBg ? 'rgba(15, 23, 42, 0.35)' : 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = pxLine * 1.15;
  ctx.stroke(outer);

  // Subtle luminous outline around every piece of the selected layer so it reads instantly.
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
 * Returns the exact pixel pitch (horizontal & vertical step) for a hexagonal honeycomb lattice.
 */
export function getHexLatticeMetrics(
  minDim: number,
  tileSettings: TileSettings,
): {
  radius: number;
  cellRadius: number;
  orientation: 'pointy' | 'flat';
  dx: number;
  dy: number;
} {
  const clampedScale = Math.max(0.15, Math.min(1.0, tileSettings.scale));
  const clampedGap = Math.max(0, Math.min(0.35, tileSettings.gap));
  const radius = Math.max(12, (minDim * clampedScale) / 2);
  const cellRadius = radius * (1 + clampedGap);
  const orientation = getHexOrientation(tileSettings.layout);
  const dx = orientation === 'pointy' ? SQRT3 * cellRadius : 1.5 * cellRadius;
  const dy = orientation === 'pointy' ? 1.5 * cellRadius : SQRT3 * cellRadius;
  return { radius, cellRadius, orientation, dx, dy };
}

/**
 * Computes edge-to-edge hexagonal honeycomb placements that completely cover [0, width] x [0, height]
 * (or the full rotated diagonal square when rotationDeg != 0), sharing all 6 hex sides evenly.
 */
export function computeTilePlacements(
  width: number,
  height: number,
  tileSettings: TileSettings,
): TilePlacement[] {
  const minDim = Math.max(1, Math.min(width, height));
  const { radius, cellRadius, orientation, dx, dy } = getHexLatticeMetrics(minDim, tileSettings);
  const isMirror = tileSettings.layout === 'mirror';

  const periodX = isMirror ? dx * 2 : dx;
  const periodY = dy * 2;

  const rawShiftX = tileSettings.offsetX * dx;
  const rawShiftY = tileSettings.offsetY * dy;
  const shiftX = ((rawShiftX % periodX) + periodX) % periodX;
  const shiftY = ((rawShiftY % periodY) + periodY) % periodY;

  const isRotated = Math.abs(tileSettings.rotationDeg) > 0.001;
  const coverW = isRotated ? Math.hypot(width, height) : width;
  const coverH = isRotated ? Math.hypot(width, height) : height;

  const originX = coverW / 2 + shiftX;
  const originY = coverH / 2 + shiftY;
  const pad = cellRadius * 2;

  const placements: TilePlacement[] = [];

  if (orientation === 'pointy') {
    const minRow = Math.floor((-pad - originY) / dy) - 1;
    const maxRow = Math.ceil((coverH + pad - originY) / dy) + 1;
    const minCol = Math.floor((-pad - originX) / dx) - 2;
    const maxCol = Math.ceil((coverW + pad - originX) / dx) + 2;

    for (let row = minRow; row <= maxRow; row++) {
      const cy = originY + row * dy;
      if (cy + radius < -1 || cy - radius > coverH + 1) continue;
      const rowOffset = Math.abs(row) % 2 === 1 ? dx / 2 : 0;

      for (let col = minCol; col <= maxCol; col++) {
        const cx = originX + col * dx + rowOffset;
        if (cx + radius < -1 || cx - radius > coverW + 1) continue;
        placements.push({
          cx,
          cy,
          radius,
          orientation,
          flipX: isMirror && Math.abs(col) % 2 === 1,
          flipY: isMirror && Math.abs(row) % 2 === 1,
        });
      }
    }
  } else {
    const minCol = Math.floor((-pad - originX) / dx) - 1;
    const maxCol = Math.ceil((coverW + pad - originX) / dx) + 1;
    const minRow = Math.floor((-pad - originY) / dy) - 2;
    const maxRow = Math.ceil((coverH + pad - originY) / dy) + 2;

    for (let col = minCol; col <= maxCol; col++) {
      const cx = originX + col * dx;
      if (cx + radius < -1 || cx - radius > coverW + 1) continue;
      const colOffset = Math.abs(col) % 2 === 1 ? dy / 2 : 0;

      for (let row = minRow; row <= maxRow; row++) {
        const cy = originY + row * dy + colOffset;
        if (cy + radius < -1 || cy - radius > coverH + 1) continue;
        placements.push({
          cx,
          cy,
          radius,
          orientation,
          flipX: false,
          flipY: false,
        });
      }
    }
  }

  return placements;
}

/**
 * Stamps a pre-rendered square motif canvas clipped to exact 6-sided hexagons across
 * [0, width] x [0, height], matching preview and high-res export 1:1.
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

  const clampedGap = Math.max(0, Math.min(0.35, tileSettings.gap));
  const radius = placements[0].radius;
  const orientation = placements[0].orientation;
  const clipRadius = clampedGap > 0.001 ? radius : radius + 0.65;
  const clipHexPath = createHexPath2D(clipRadius, orientation);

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
    ctx.clip(clipHexPath);
    if (p.flipX || p.flipY) {
      ctx.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1);
    }
    ctx.drawImage(tileSurface, -clipRadius, -clipRadius, clipRadius * 2, clipRadius * 2);
    ctx.restore();
  }

  if (options?.showTileBorders) {
    const isLightBg =
      options.backgroundColor?.toLowerCase() === '#ffffff' ||
      options.backgroundColor?.toLowerCase() === '#f5f0e8';
    const guideHex = createHexPath2D(radius, orientation);
    ctx.strokeStyle = isLightBg ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1;
    for (const p of placements) {
      ctx.save();
      ctx.translate(p.cx, p.cy);
      ctx.stroke(guideHex);
      ctx.restore();
    }
  }

  ctx.restore();
}
