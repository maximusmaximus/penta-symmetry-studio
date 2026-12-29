import {
  createRenderCanvas,
  getRenderContext,
  releaseRenderCanvas,
  renderHighResComposite,
  renderSectionLayerImageData,
  yieldToMain,
} from '@/lib/engine/highResRenderer';
import type { StudioState } from '@/lib/engine/types';
import { RENDER_ORDER } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { triggerBlobDownload } from './download';
import type { ExportResult } from './exportPng';
import { DEFAULT_EXPORT_SPEC, type ResolvedExportSpec } from './options';

function createSolidBackgroundImageData(
  hexColor: string,
  width: number,
  height: number,
): ImageData {
  const canvas = createRenderCanvas(width, height);
  try {
    const ctx = getRenderContext(canvas);
    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  } finally {
    releaseRenderCanvas(canvas);
  }
}

export async function exportPsd(
  state: StudioState,
  onProgress?: (progress: number) => void,
  spec: ResolvedExportSpec = DEFAULT_EXPORT_SPEC,
): Promise<ExportResult> {
  const { writePsd } = await import('ag-psd');
  type PsdDoc = Parameters<typeof writePsd>[0];
  type PsdLayer = NonNullable<PsdDoc['children']>[number];

  // Respect device memory hint and cap peak pixel area for reliable browser PSD writing.
  const deviceMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const maxDim = Math.max(spec.widthPx, spec.heightPx);
  const area = spec.widthPx * spec.heightPx;
  const capScale = Math.min(
    1,
    maxDim > 5200 ? 5200 / maxDim : 1,
    area > 20_000_000 ? Math.sqrt(20_000_000 / area) : 1,
  );
  const scaleList =
    deviceMem !== undefined && deviceMem <= 4
      ? [capScale * 0.72, capScale * 0.52]
      : [capScale, capScale * 0.72, capScale * 0.52];

  let lastError: unknown;
  for (let i = 0; i < scaleList.length; i++) {
    const factor = scaleList[i];
    const width = Math.max(256, Math.round(spec.widthPx * factor));
    const height = Math.max(256, Math.round(spec.heightPx * factor));
    try {
      const effectiveDpi = Math.max(1, Math.round(width / spec.widthIn));
      const layers: PsdLayer[] = [];

      layers.push({
        name: 'Background',
        left: 0,
        top: 0,
        imageData: createSolidBackgroundImageData(state.backgroundColor, width, height),
      });
      onProgress?.(0.15);
      await yieldToMain();

      for (let s = 0; s < RENDER_ORDER.length; s++) {
        const id = RENDER_ORDER[s];
        const tight = renderSectionLayerImageData(state, id, width, height);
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

      const composite = await renderHighResComposite(state, {
        widthPx: width,
        heightPx: height,
        transparent: false,
        includeGuides: false,
      });
      let compositeImageData: ImageData;
      try {
        const ctx = getRenderContext(composite.canvas);
        compositeImageData = ctx.getImageData(0, 0, width, height);
      } finally {
        releaseRenderCanvas(composite.canvas);
      }
      onProgress?.(0.84);
      await yieldToMain();

      const psd: PsdDoc = {
        width,
        height,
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
      const fallbackUsed = width < spec.widthPx || height < spec.heightPx;
      const suffix = state.viewMode === 'tile' ? '-tiled' : '';
      const filename = `penta-symmetry${suffix}-${spec.filenameSize}-${effectiveDpi}dpi.psd`;

      triggerBlobDownload(blob, filename);
      onProgress?.(1);

      return {
        actualWidth: width,
        actualHeight: height,
        effectiveDpi,
        fallbackUsed,
        filename,
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('PSD export failed');
}
