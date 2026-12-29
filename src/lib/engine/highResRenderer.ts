import { EXPORT_PX, RENDER_ORDER, type SectionId } from '@/lib/geometry/constants';
import { PENTAGON_Y_CENTER_OFFSET, getSectionMaxRadius } from '@/lib/geometry/domains';
import {
  HEX_MOTIF_FIT,
  getPentagonFrame,
  renderGuidesPass,
  renderSectionPass,
  stampTiledSurface,
} from './renderer';
import type { StudioState } from './types';

export type RenderSurface = OffscreenCanvas | HTMLCanvasElement;

export interface HighResCompositeResult {
  canvas: RenderSurface;
  actualSize: number;
  fallbackUsed: boolean;
}

export interface TightLayerResult {
  imageData: ImageData;
  left: number;
  top: number;
  width: number;
  height: number;
}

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

async function renderSingleTileSurface(
  state: StudioState,
  size: number,
  options: {
    transparent?: boolean;
    includeGuides?: boolean;
    onlySection?: SectionId;
    scaleFactor?: number;
    onProgress?: (progress: number) => void;
    progressCap?: number;
  },
): Promise<RenderSurface> {
  const canvas = createRenderCanvas(size, size);
  try {
    const ctx = getRenderContext(canvas);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (options.transparent) {
      ctx.clearRect(0, 0, size, size);
    } else {
      ctx.fillStyle = state.backgroundColor;
      ctx.fillRect(0, 0, size, size);
    }

    const factor = options.scaleFactor ?? 1;
    const frame =
      factor > 1
        ? {
            scale: size / 2 / factor,
            originX: size / 2,
            originY: size / 2 + (size / 2 / factor) * PENTAGON_Y_CENTER_OFFSET,
          }
        : getPentagonFrame(size, size, 0.45);

    const baseOptions = {
      width: size,
      height: size,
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
    transparent?: boolean;
    includeGuides?: boolean;
    onProgress?: (progress: number) => void;
  } = {},
): Promise<HighResCompositeResult> {
  const requestedSize = options.size ?? EXPORT_PX;
  const candidateSizes = requestedSize > 2750 ? [requestedSize, 2750, 2200] : [requestedSize];

  let lastError: unknown;
  for (let i = 0; i < candidateSizes.length; i++) {
    const size = candidateSizes[i];
    let canvas: RenderSurface | null = null;
    try {
      if (state.viewMode === 'tile') {
        const tilePx = Math.min(size, Math.max(768, Math.ceil(size * state.tile.scale * 1.25)));
        const tileCanvas = await renderSingleTileSurface(state, tilePx, {
          transparent: options.transparent,
          includeGuides: options.includeGuides,
          scaleFactor: HEX_MOTIF_FIT,
          onProgress: options.onProgress,
          progressCap: 0.72,
        });
        try {
          canvas = createRenderCanvas(size, size);
          const ctx = getRenderContext(canvas);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          stampTiledSurface(ctx, tileCanvas, size, size, state.tile, {
            backgroundColor: options.transparent ? undefined : state.backgroundColor,
            showTileBorders: false,
          });
        } finally {
          releaseRenderCanvas(tileCanvas);
        }
        options.onProgress?.(0.92);
        return {
          canvas,
          actualSize: size,
          fallbackUsed: i > 0,
        };
      }

      canvas = await renderSingleTileSurface(state, size, {
        transparent: options.transparent,
        includeGuides: options.includeGuides,
        onProgress: options.onProgress,
        progressCap: 0.85,
      });
      options.onProgress?.(0.92);
      return {
        canvas,
        actualSize: size,
        fallbackUsed: i > 0,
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
  canvasSize: number,
): TightLayerResult | null {
  if (!state.sections[sectionId].asset) {
    return null;
  }

  if (state.viewMode === 'tile') {
    const tilePx = Math.min(canvasSize, Math.max(512, Math.ceil(canvasSize * state.tile.scale * 1.2)));
    const tileCanvas = createRenderCanvas(tilePx, tilePx);
    const outCanvas = createRenderCanvas(canvasSize, canvasSize);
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
          originY: tilePx / 2 + (tilePx / 2 / HEX_MOTIF_FIT) * PENTAGON_Y_CENTER_OFFSET,
          scale: tilePx / 2 / HEX_MOTIF_FIT,
        },
        sectionId,
      );

      const outCtx = getRenderContext(outCanvas);
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = 'high';
      stampTiledSurface(outCtx, tileCanvas, canvasSize, canvasSize, state.tile, {
        showTileBorders: false,
      });
      const imageData = outCtx.getImageData(0, 0, canvasSize, canvasSize);
      return { imageData, left: 0, top: 0, width: canvasSize, height: canvasSize };
    } finally {
      releaseRenderCanvas(tileCanvas);
      releaseRenderCanvas(outCanvas);
    }
  }

  const frame = getPentagonFrame(canvasSize, canvasSize, 0.45);
  const scale = frame.scale;
  const radius = getSectionMaxRadius(sectionId);
  const centerX = frame.originX;
  const centerY = frame.originY;

  const left = Math.max(0, Math.floor(centerX - radius * scale) - 4);
  const top = Math.max(0, Math.floor(centerY - radius * scale) - 4);
  const right = Math.min(canvasSize, Math.ceil(centerX + radius * scale) + 4);
  const bottom = Math.min(canvasSize, Math.ceil(centerY + radius * scale) + 4);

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
    size,
    transparent: false,
    includeGuides: false,
  });
  try {
    return await canvasToBlob(result.canvas, 'image/jpeg', 0.88);
  } finally {
    releaseRenderCanvas(result.canvas);
  }
}
