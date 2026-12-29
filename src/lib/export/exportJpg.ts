import {
  canvasToBlob,
  releaseRenderCanvas,
  renderHighResComposite,
} from '@/lib/engine/highResRenderer';
import type { StudioState } from '@/lib/engine/types';
import { EXPORT_DPI, EXPORT_PX } from '@/lib/geometry/constants';
import { triggerBlobDownload } from './download';
import type { ExportResult } from './exportPng';
import { injectJpegDpi } from './jpgDpi';

export async function exportJpg(
  state: StudioState,
  onProgress?: (progress: number) => void,
): Promise<ExportResult> {
  const result = await renderHighResComposite(state, {
    size: EXPORT_PX,
    transparent: false,
    includeGuides: false,
    onProgress,
  });

  let rawBlob: Blob;
  try {
    rawBlob = await canvasToBlob(result.canvas, 'image/jpeg', 0.95);
  } finally {
    releaseRenderCanvas(result.canvas);
  }

  const effectiveDpi = Math.round((result.actualSize / EXPORT_PX) * EXPORT_DPI);
  const bytes = new Uint8Array(await rawBlob.arrayBuffer());
  const withDpi = injectJpegDpi(bytes, effectiveDpi);
  const dpiBuffer = withDpi.buffer.slice(
    withDpi.byteOffset,
    withDpi.byteOffset + withDpi.byteLength,
  ) as ArrayBuffer;
  const finalBlob = new Blob([dpiBuffer], { type: 'image/jpeg' });

  const suffix = state.viewMode === 'tile' ? '-tiled' : '';
  const filename = result.fallbackUsed
    ? `penta-symmetry${suffix}-11x11-${effectiveDpi}dpi.jpg`
    : `penta-symmetry${suffix}-11x11-350dpi.jpg`;
  triggerBlobDownload(finalBlob, filename);
  onProgress?.(1);

  return {
    actualSize: result.actualSize,
    fallbackUsed: result.fallbackUsed,
    filename,
  };
}
