import { RENDER_ORDER, type SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS, createSectionPath2D } from '@/lib/geometry/domains';
import { D5_TRANSFORMS, applySymmetryTransform } from '@/lib/geometry/symmetry';
import type { ImageTransform, SectionAsset, StudioState } from './types';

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

  // Draw crisp minimal structural lines across all 10 D5 transforms.
  ctx.strokeStyle = isLightBg ? 'rgba(15, 23, 42, 0.24)' : 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = pxLine * 1.15;

  const drawnSections: SectionId[] = ['teal', 'red', 'purple'];
  for (const t of D5_TRANSFORMS) {
    ctx.save();
    applySymmetryTransform(ctx, t);
    ctx.beginPath();
    for (const id of drawnSections) {
      for (const seg of FUNDAMENTAL_DOMAINS[id].guideSegments) {
        ctx.moveTo(seg.a.x, seg.a.y);
        ctx.lineTo(seg.b.x, seg.b.y);
      }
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
