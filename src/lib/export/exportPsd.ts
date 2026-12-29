import {
  createRenderCanvas,
  getRenderContext,
  releaseRenderCanvas,
  renderHighResComposite,
  renderSectionLayerImageData,
  yieldToMain,
} from '@/lib/engine/highResRenderer';
import type { StudioState } from '@/lib/engine/types';
import { EXPORT_DPI, EXPORT_PX, RENDER_ORDER } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { triggerBlobDownload } from './download';
import type { ExportResult } from './exportPng';

function createSolidBackgroundImageData(hexColor: string, size: number): ImageData {
  const canvas = createRenderCanvas(size, size);
  try {
    const ctx = getRenderContext(canvas);
    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, size, size);
    return ctx.getImageData(0, 0, size, size);
  } finally {
    releaseRenderCanvas(canvas);
  }
}

export async function exportPsd(
  state: StudioState,
  onProgress?: (progress: number) => void,
): Promise<ExportResult> {
  const { writePsd } = await import('ag-psd');
  type PsdDoc = Parameters<typeof writePsd>[0];
  type PsdLayer = NonNullable<PsdDoc['children']>[number];

  // Check navigator.deviceMemory hint to reduce OOM risk on constrained devices.
  const deviceMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const candidateSizes = deviceMem !== undefined && deviceMem <= 4 ? [2750, 2200] : [EXPORT_PX, 2750, 2200];

  let lastError: unknown;
  for (let i = 0; i < candidateSizes.length; i++) {
    const size = candidateSizes[i];
    try {
      const effectiveDpi = Math.round((size / EXPORT_PX) * EXPORT_DPI);
      const layers: PsdLayer[] = [];

      // Solid background layer
      layers.push({
        name: 'Background',
        left: 0,
        top: 0,
        imageData: createSolidBackgroundImageData(state.backgroundColor, size),
      });
      onProgress?.(0.15);
      await yieldToMain();

      // Sequential per-section masked layers with tight bounding boxes to minimize peak RAM.
      for (let s = 0; s < RENDER_ORDER.length; s++) {
        const id = RENDER_ORDER[s];
        const tight = renderSectionLayerImageData(state, id, size);
        if (tight) {
          layers.push({
            name: FUNDAMENTAL_DOMAINS[id].psdName,
            left: tight.left,
            top: tight.top,
            imageData: tight.imageData,
          });
        }
        onProgress?.(0.15 + ((s + 1) / RENDER_ORDER.length) * 0.55);
        await yieldToMain();
      }

      // Composite preview image for OS thumbnails / viewers.
      const composite = await renderHighResComposite(state, {
        size,
        transparent: false,
        includeGuides: false,
      });
      let compositeImageData: ImageData;
      try {
        const ctx = getRenderContext(composite.canvas);
        compositeImageData = ctx.getImageData(0, 0, size, size);
      } finally {
        releaseRenderCanvas(composite.canvas);
      }
      onProgress?.(0.84);
      await yieldToMain();

      const psd: PsdDoc = {
        width: size,
        height: size,
        channels: 3,
        bitsPerChannel: 8,
        imageData: compositeImageData,
        children: layers,
        imageResources: {
          resolutionInfo: {
            horizontalResolution: effectiveDpi,
            horizontalResolutionUnit: 'PPI',
            widthUnit: 'Inches',
            verticalResolution: effectiveDpi,
            verticalResolutionUnit: 'PPI',
            heightUnit: 'Inches',
          },
        },
      };

      const arrayBuffer = writePsd(psd, { generateThumbnail: false });
      const blob = new Blob([arrayBuffer], { type: 'image/vnd.adobe.photoshop' });
      const fallbackUsed = size !== EXPORT_PX;
      const suffix = state.viewMode === 'tile' ? '-tiled' : '';
      const filename = fallbackUsed
        ? `penta-symmetry${suffix}-11x11-${effectiveDpi}dpi.psd`
        : `penta-symmetry${suffix}-11x11-350dpi.psd`;

      triggerBlobDownload(blob, filename);
      onProgress?.(1);

      return {
        actualSize: size,
        fallbackUsed,
        filename,
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('PSD export failed');
}
