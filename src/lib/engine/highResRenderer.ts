import { EXPORT_PX, RENDER_ORDER, type SectionId } from '@/lib/geometry/constants';
import { getSectionMaxRadius } from '@/lib/geometry/domains';
import { renderGuidesPass, renderSectionPass } from './renderer';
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
      canvas = createRenderCanvas(size, size);
      const ctx = getRenderContext(canvas);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (options.transparent) {
        ctx.clearRect(0, 0, size, size);
      } else {
        ctx.fillStyle = state.backgroundColor;
        ctx.fillRect(0, 0, size, size);
      }

      const baseOptions = {
        width: size,
        height: size,
        state,
        showEmptyTints: false,
        highlightActive: false,
        showGuides: false,
        originX: size / 2,
        originY: size / 2,
        scale: size / 2,
      };

      for (let s = 0; s < RENDER_ORDER.length; s++) {
        renderSectionPass(ctx, baseOptions, RENDER_ORDER[s]);
        options.onProgress?.(((s + 1) / RENDER_ORDER.length) * 0.85);
        await yieldToMain();
      }

      if (options.includeGuides) {
        renderGuidesPass(ctx, { ...baseOptions, showGuides: true });
      }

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
 * Renders a single masked section into a tight bounding-box canvas to minimize memory
 * during layered PSD export, immediately releasing the temporary canvas.
 */
export function renderSectionLayerImageData(
  state: StudioState,
  sectionId: SectionId,
  canvasSize: number,
): TightLayerResult | null {
  if (!state.sections[sectionId].asset) {
    return null;
  }

  const scale = canvasSize / 2;
  const radius = getSectionMaxRadius(sectionId);
  const center = canvasSize / 2;

  const left = Math.max(0, Math.floor(center - radius * scale) - 4);
  const top = Math.max(0, Math.floor(center - radius * scale) - 4);
  const right = Math.min(canvasSize, Math.ceil(center + radius * scale) + 4);
  const bottom = Math.min(canvasSize, Math.ceil(center + radius * scale) + 4);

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
        originX: center - left,
        originY: center - top,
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
