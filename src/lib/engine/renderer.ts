import { RENDER_ORDER, type SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS, createSectionPath2D, type Segment2D } from '@/lib/geometry/domains';
import { D5_TRANSFORMS, applySymmetryTransform } from '@/lib/geometry/symmetry';
import type { ImageTransform, SectionAsset, StudioState, TileSettings } from './types';

export interface RenderOptions {
  width: number;
  height: number;
  state: StudioState;
  showGuides?: boolean;
  showEmptyTints?: boolean;
  highlightActive?: boolean;
  onlySection?: SectionId;
  skipBackground?: boolean;
  /** Center offset in CSS/pixel coordinates inside the target canvas (used for cropped PSD layer passes). */
  originX?: number;
  originY?: number;
  /** Scale factor mapping normalized radius 1.0 to canvas pixels. Defaults to min(width, height) / 2. */
  scale?: number;
  /** Tiny outward polygon bleed (in normalized units) to eliminate 0.5px AA seams along mirror axes. */
  bleedEpsilon?: number;
}

export interface TilePlacement {
  x: number;
  y: number;
  size: number;
  flipX: boolean;
  flipY: boolean;
}

export function getUniqueGuideSegments(): Segment2D[] {
  const seen = new Set<string>();
  const unique: Segment2D[] = [];
  for (const id of ['purple', 'gold', 'red', 'teal'] as const) {
    for (const seg of FUNDAMENTAL_DOMAINS[id].guideSegments) {
      const a = `${seg.a.x.toFixed(5)},${seg.a.y.toFixed(5)}`;
      const b = `${seg.b.x.toFixed(5)},${seg.b.y.toFixed(5)}`;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(seg);
      }
    }
  }
  return unique;
}

const UNIQUE_GUIDE_SEGMENTS = getUniqueGuideSegments();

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

  // Slight overfill (1.06x) guarantees edges stay covered during subtle seam bleed.
  drawW *= 1.06;
  drawH *= 1.06;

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

function drawEmptyTint(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  sectionId: SectionId,
  isActive: boolean,
): void {
  const domain = FUNDAMENTAL_DOMAINS[sectionId];
  const grad = ctx.createRadialGradient(
    domain.centroid.x,
    domain.centroid.y,
    0,
    domain.centroid.x,
    domain.centroid.y,
    Math.max(domain.fitBounds.width, domain.fitBounds.height) * 0.95,
  );
  const centerAlpha = isActive ? '52' : '2c';
  const outerAlpha = isActive ? '24' : '12';
  grad.addColorStop(0, `${domain.color}${centerAlpha}`);
  grad.addColorStop(1, `${domain.color}${outerAlpha}`);
  ctx.fillStyle = grad;
  ctx.fillRect(-4.5, -4.5, 9, 9);
}

/**
 * Renders a single section across all 10 D5 symmetry transforms into the current context.
 */
export function renderSectionPass(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: RenderOptions,
  sectionId: SectionId,
): void {
  const {
    width,
    height,
    state,
    showEmptyTints = false,
    highlightActive = false,
    originX = width / 2,
    originY = height / 2,
    scale = Math.min(width, height) / 2,
    bleedEpsilon = 1.25 / Math.max(1, scale),
  } = options;

  const section = state.sections[sectionId];
  if (!section.asset && !showEmptyTints) {
    return;
  }

  // Only bleed outward along mirror/under-layer edges; inner top layer stays mathematically crisp.
  const effectiveBleed = sectionId === 'purple' ? bleedEpsilon * 0.45 : bleedEpsilon;
  const clipPath = createSectionPath2D(sectionId, effectiveBleed);
  const isActive = highlightActive && state.activeSection === sectionId;

  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(scale, scale);

  for (const t of D5_TRANSFORMS) {
    ctx.save();
    applySymmetryTransform(ctx, t);
    ctx.clip(clipPath);
    if (section.asset) {
      drawCoverImage(ctx, section.asset, section.transform, sectionId);
    } else if (showEmptyTints) {
      drawEmptyTint(ctx, sectionId, isActive);
    }
    ctx.restore();
  }

  ctx.restore();
}

export function renderGuidesPass(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: RenderOptions,
): void {
  const {
    width,
    height,
    state,
    highlightActive = false,
    originX = width / 2,
    originY = height / 2,
    scale = Math.min(width, height) / 2,
  } = options;

  const pxLine = 1 / Math.max(1, scale);
  const isLightBg =
    state.backgroundColor.toLowerCase() === '#ffffff' ||
    state.backgroundColor.toLowerCase() === '#f5f0e8';

  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Draw crisp minimal structural lines across all 10 D5 transforms (deduplicated).
  ctx.strokeStyle = isLightBg ? 'rgba(15, 23, 42, 0.24)' : 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = pxLine * 1.15;

  for (const t of D5_TRANSFORMS) {
    ctx.save();
    applySymmetryTransform(ctx, t);
    ctx.beginPath();
    for (const seg of UNIQUE_GUIDE_SEGMENTS) {
      ctx.moveTo(seg.a.x, seg.a.y);
      ctx.lineTo(seg.b.x, seg.b.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Subtle highlight around the currently active region.
  if (highlightActive) {
    const activeDomain = FUNDAMENTAL_DOMAINS[state.activeSection];
    ctx.strokeStyle = activeDomain.accentLight;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = pxLine * 1.8;
    for (const t of D5_TRANSFORMS) {
      ctx.save();
      applySymmetryTransform(ctx, t);
      ctx.beginPath();
      for (const seg of activeDomain.guideSegments) {
        ctx.moveTo(seg.a.x, seg.a.y);
        ctx.lineTo(seg.b.x, seg.b.y);
      }
      ctx.stroke();
      ctx.restore();
    }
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
 * Computes tile placements that completely cover [0, width] x [0, height]
 * centered around the viewport midpoint, supporting grid, brick, mirror, gap, and rotation.
 */
export function computeTilePlacements(
  width: number,
  height: number,
  tileSettings: TileSettings,
): TilePlacement[] {
  const minDim = Math.max(1, Math.min(width, height));
  const clampedScale = Math.max(0.15, Math.min(1.0, tileSettings.scale));
  const clampedGap = Math.max(0, Math.min(0.35, tileSettings.gap));
  const tileSize = Math.max(16, minDim * clampedScale);
  const step = tileSize * (1 + clampedGap);

  const periodX = tileSettings.layout === 'mirror' ? step * 2 : step;
  const periodY = tileSettings.layout === 'mirror' ? step * 2 : step;

  // Wrap offsets modulo one full period so panning stays seamlessly infinite.
  const rawShiftX = tileSettings.offsetX * step;
  const rawShiftY = tileSettings.offsetY * step;
  const shiftX = ((rawShiftX % periodX) + periodX) % periodX;
  const shiftY = ((rawShiftY % periodY) + periodY) % periodY;

  const isRotated = Math.abs(tileSettings.rotationDeg) > 0.001;
  const coverW = isRotated ? Math.hypot(width, height) : width;
  const coverH = isRotated ? Math.hypot(width, height) : height;

  const centerX = coverW / 2 - tileSize / 2 + shiftX;
  const centerY = coverH / 2 - tileSize / 2 + shiftY;

  const minRow = Math.floor(-centerY / step) - 1;
  const maxRow = Math.ceil((coverH - centerY) / step) + 1;
  const minColBase = Math.floor(-centerX / step) - 2;
  const maxColBase = Math.ceil((coverW - centerX) / step) + 2;

  const placements: TilePlacement[] = [];
  for (let row = minRow; row <= maxRow; row++) {
    const y = centerY + row * step;
    if (y + tileSize < -0.5 || y > coverH + 0.5) continue;

    const brickOffset =
      tileSettings.layout === 'brick' && Math.abs(row) % 2 === 1 ? step / 2 : 0;

    for (let col = minColBase; col <= maxColBase; col++) {
      const x = centerX + col * step + brickOffset;
      if (x + tileSize < -0.5 || x > coverW + 0.5) continue;

      placements.push({
        x,
        y,
        size: tileSize,
        flipX: tileSettings.layout === 'mirror' && Math.abs(col) % 2 === 1,
        flipY: tileSettings.layout === 'mirror' && Math.abs(row) % 2 === 1,
      });
    }
  }
  return placements;
}

/**
 * Stamps a pre-rendered square tile canvas across [0, width] x [0, height]
 * using the exact placement math shared between preview and high-res export.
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
  const clampedGap = Math.max(0, Math.min(0.35, tileSettings.gap));
  // Slight 0.5px overlap prevents hairline seams when tiles touch; zero overlap when gapped.
  const seamPad = clampedGap > 0.001 ? 0 : 0.5;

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
    if (p.flipX || p.flipY) {
      ctx.translate(p.x + p.size / 2, p.y + p.size / 2);
      ctx.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1);
      ctx.drawImage(
        tileSurface,
        -p.size / 2 - seamPad,
        -p.size / 2 - seamPad,
        p.size + seamPad * 2,
        p.size + seamPad * 2,
      );
    } else {
      ctx.drawImage(
        tileSurface,
        p.x - seamPad,
        p.y - seamPad,
        p.size + seamPad * 2,
        p.size + seamPad * 2,
      );
    }
    ctx.restore();
  }

  if (options?.showTileBorders) {
    const isLightBg =
      options.backgroundColor?.toLowerCase() === '#ffffff' ||
      options.backgroundColor?.toLowerCase() === '#f5f0e8';
    ctx.strokeStyle = isLightBg ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    for (const p of placements) {
      ctx.strokeRect(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5, Math.round(p.size), Math.round(p.size));
    }
  }

  ctx.restore();
}
