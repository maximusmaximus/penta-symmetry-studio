import { EXPORT_PX, RENDER_ORDER, type SectionId } from '@/lib/geometry/constants';
import { getSectionMaxRadius } from '@/lib/geometry/domains';
import {
  getPentagonFrame,
  renderGuidesPass,
  renderSectionPass,
  stampTiledSurface,
} from './renderer';
import type { StudioState } from './types';

export type RenderSurface = OffscreenCanvas | HTMLCanvasElement;

export interface HighResCompositeResult {
  canvas: RenderSurface;
  actualWidth: number;
  actualHeight: number;
  fallbackUsed: boolean;
}

export interface TightLayerResult {
  imageData: ImageData;
  left: number;
  top: number;
  width: number;
  height: number;
}

const MAX_CANVAS_DIM = 6000;
const MAX_CANVAS_AREA = 26_000_000;

export function createRenderCanvas(width: number, height: number): RenderSurface {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function getRenderContext(
  canvas: RenderSurface,
): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }
  return ctx as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}

export function releaseRenderCanvas(canvas: RenderSurface): void {
  canvas.width = 0;
  canvas.height = 0;
}

export async function canvasToBlob(
  canvas: RenderSurface,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: mimeType, quality });
  }
  return new Promise<Blob>((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(`Failed to encode ${mimeType}`))),
      mimeType,
      quality,
    );
  });
}

export function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function buildCandidateDimensions(
  requestedW: number,
  requestedH: number,
): { width: number; height: number; scaledDown: boolean }[] {
  const maxDim = Math.max(requestedW, requestedH);
  const area = requestedW * requestedH;
  const dimCapScale = maxDim > MAX_CANVAS_DIM ? MAX_CANVAS_DIM / maxDim : 1;
  const areaCapScale = area > MAX_CANVAS_AREA ? Math.sqrt(MAX_CANVAS_AREA / area) : 1;
  const baseScale = Math.min(1, dimCapScale, areaCapScale);

  const scales = [baseScale, baseScale * 0.72, baseScale * 0.52];
  const seen = new Set<string>();
  const candidates: { width: number; height: number; scaledDown: boolean }[] = [];

  for (let i = 0; i < scales.length; i++) {
    const s = scales[i];
    const width = Math.max(256, Math.round(requestedW * s));
    const height = Math.max(256, Math.round(requestedH * s));
    const key = `${width}x${height}`;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({
      width,
      height,
      scaledDown: width < requestedW || height < requestedH,
    });
  }

  return candidates;
}

async function renderSingleTileSurface(
  state: StudioState,
  width: number,
  height: number,
  options: {
    transparent?: boolean;
    includeGuides?: boolean;
    onlySection?: SectionId;
    centeredUnitCircle?: boolean;
    onProgress?: (progress: number) => void;
    progressCap?: number;
  },
): Promise<RenderSurface> {
  const canvas = createRenderCanvas(width, height);
  try {
    const ctx = getRenderContext(canvas);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (options.transparent) {
      ctx.clearRect(0, 0, width, height);
    } else {
      ctx.fillStyle = state.backgroundColor;
      ctx.fillRect(0, 0, width, height);
    }

    const frame = options.centeredUnitCircle
      ? {
          originX: width / 2,
          originY: height / 2,
          scale: Math.min(width, height) / 2,
        }
      : getPentagonFrame(width, height, 0.44, state.modelId);

    const baseOptions = {
      width,
      height,
      state,
      showEmptyTints: false,
      highlightActive: false,
      showGuides: false,
      originX: frame.originX,
      originY: frame.originY,
      scale: frame.scale,
    };

    const cap = options.progressCap ?? 0.85;
    if (options.onlySection) {
      renderSectionPass(ctx, baseOptions, options.onlySection);
      options.onProgress?.(cap);
    } else {
      for (let s = 0; s < RENDER_ORDER.length; s++) {
        renderSectionPass(ctx, baseOptions, RENDER_ORDER[s]);
        options.onProgress?.(((s + 1) / RENDER_ORDER.length) * cap);
        await yieldToMain();
      }
      if (options.includeGuides) {
        renderGuidesPass(ctx, { ...baseOptions, showGuides: true });
      }
    }

    return canvas;
  } catch (err) {
    releaseRenderCanvas(canvas);
    throw err;
  }
}

export async function renderHighResComposite(
  state: StudioState,
  options: {
    size?: number;
    widthPx?: number;
    heightPx?: number;
    transparent?: boolean;
    includeGuides?: boolean;
    onProgress?: (progress: number) => void;
  } = {},
): Promise<HighResCompositeResult> {
  const requestedW = options.widthPx ?? options.size ?? EXPORT_PX;
  const requestedH = options.heightPx ?? options.size ?? EXPORT_PX;
  const candidates = buildCandidateDimensions(requestedW, requestedH);

  let lastError: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const { width, height, scaledDown } = candidates[i];
    let canvas: RenderSurface | null = null;
    try {
      if (state.viewMode === 'tile') {
        const minDim = Math.min(width, height);
        const tilePx = Math.min(
          Math.max(width, height, 768),
          Math.max(768, Math.ceil(minDim * state.tile.scale * 1.25)),
        );
        const tileCanvas = await renderSingleTileSurface(state, tilePx, tilePx, {
          // Transparent outside the pentagon so negative-gap overlaps layer cleanly.
          transparent: true,
          includeGuides: options.includeGuides,
          centeredUnitCircle: true,
          onProgress: options.onProgress,
          progressCap: 0.72,
        });
        try {
          canvas = createRenderCanvas(width, height);
          const ctx = getRenderContext(canvas);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          stampTiledSurface(ctx, tileCanvas, width, height, state.tile, {
            backgroundColor: options.transparent ? undefined : state.backgroundColor,
            showTileBorders: false,
            modelId: state.modelId,
          });
        } finally {
          releaseRenderCanvas(tileCanvas);
        }
        options.onProgress?.(0.92);
        return {
          canvas,
          actualWidth: width,
          actualHeight: height,
          fallbackUsed: scaledDown,
        };
      }

      canvas = await renderSingleTileSurface(state, width, height, {
        transparent: options.transparent,
        includeGuides: options.includeGuides,
        onProgress: options.onProgress,
        progressCap: 0.85,
      });
      options.onProgress?.(0.92);
      return {
        canvas,
        actualWidth: width,
        actualHeight: height,
        fallbackUsed: scaledDown,
      };
    } catch (err) {
      lastError = err;
      if (canvas) releaseRenderCanvas(canvas);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('High-resolution render failed');
}

/**
 * Renders a single masked section into a tight bounding-box canvas (or tiled full-frame
 * layer when in tiled view) to minimize peak memory during layered PSD export.
 */
export function renderSectionLayerImageData(
  state: StudioState,
  sectionId: SectionId,
  canvasWidth: number,
  canvasHeight = canvasWidth,
): TightLayerResult | null {
  if (!state.sections[sectionId].asset) {
    return null;
  }

  if (state.viewMode === 'tile') {
    const minDim = Math.min(canvasWidth, canvasHeight);
    const tilePx = Math.min(
      Math.max(canvasWidth, canvasHeight, 512),
      Math.max(512, Math.ceil(minDim * state.tile.scale * 1.2)),
    );
    const tileCanvas = createRenderCanvas(tilePx, tilePx);
    const outCanvas = createRenderCanvas(canvasWidth, canvasHeight);
    try {
      const tileCtx = getRenderContext(tileCanvas);
      tileCtx.imageSmoothingEnabled = true;
      tileCtx.imageSmoothingQuality = 'high';
      tileCtx.clearRect(0, 0, tilePx, tilePx);
      renderSectionPass(
        tileCtx,
        {
          width: tilePx,
          height: tilePx,
          state,
          showEmptyTints: false,
          highlightActive: false,
          showGuides: false,
          originX: tilePx / 2,
          originY: tilePx / 2,
          scale: tilePx / 2,
        },
        sectionId,
      );

      const outCtx = getRenderContext(outCanvas);
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = 'high';
      stampTiledSurface(outCtx, tileCanvas, canvasWidth, canvasHeight, state.tile, {
        showTileBorders: false,
        modelId: state.modelId,
      });
      const imageData = outCtx.getImageData(0, 0, canvasWidth, canvasHeight);
      return { imageData, left: 0, top: 0, width: canvasWidth, height: canvasHeight };
    } finally {
      releaseRenderCanvas(tileCanvas);
      releaseRenderCanvas(outCanvas);
    }
  }

  const frame = getPentagonFrame(canvasWidth, canvasHeight, 0.44, state.modelId);
  const scale = frame.scale;
  const radius = getSectionMaxRadius(sectionId);
  const centerX = frame.originX;
  const centerY = frame.originY;

  const left = Math.max(0, Math.floor(centerX - radius * scale) - 4);
  const top = Math.max(0, Math.floor(centerY - radius * scale) - 4);
  const right = Math.min(canvasWidth, Math.ceil(centerX + radius * scale) + 4);
  const bottom = Math.min(canvasHeight, Math.ceil(centerY + radius * scale) + 4);

  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);

  const canvas = createRenderCanvas(width, height);
  try {
    const ctx = getRenderContext(canvas);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, width, height);

    renderSectionPass(
      ctx,
      {
        width,
        height,
        state,
        showEmptyTints: false,
        highlightActive: false,
        showGuides: false,
        originX: centerX - left,
        originY: centerY - top,
        scale,
      },
      sectionId,
    );

    const imageData = ctx.getImageData(0, 0, width, height);
    return { imageData, left, top, width, height };
  } finally {
    releaseRenderCanvas(canvas);
  }
}

export async function renderPreviewBlob(state: StudioState, size = 768): Promise<Blob> {
  const result = await renderHighResComposite(state, {
    widthPx: size,
    heightPx: size,
    transparent: false,
    includeGuides: false,
  });
  try {
    return await canvasToBlob(result.canvas, 'image/jpeg', 0.88);
  } finally {
    releaseRenderCanvas(result.canvas);
  }
}
