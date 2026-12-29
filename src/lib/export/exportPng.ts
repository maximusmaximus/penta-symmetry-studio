import {
  canvasToBlob,
  releaseRenderCanvas,
  renderHighResComposite,
} from '@/lib/engine/highResRenderer';
import type { StudioState } from '@/lib/engine/types';
import { EXPORT_DPI, EXPORT_PX } from '@/lib/geometry/constants';
import { triggerBlobDownload } from './download';
import { injectPngDpi } from './pngDpi';

export interface ExportResult {
  actualSize: number;
  fallbackUsed: boolean;
  filename: string;
}

export async function exportPng(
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
    rawBlob = await canvasToBlob(result.canvas, 'image/png');
  } finally {
    releaseRenderCanvas(result.canvas);
  }

  const effectiveDpi = Math.round((result.actualSize / EXPORT_PX) * EXPORT_DPI);
  const bytes = new Uint8Array(await rawBlob.arrayBuffer());
  const withDpi = injectPngDpi(bytes, effectiveDpi);
  const dpiBuffer = withDpi.buffer.slice(
    withDpi.byteOffset,
    withDpi.byteOffset + withDpi.byteLength,
  ) as ArrayBuffer;
  const finalBlob = new Blob([dpiBuffer], { type: 'image/png' });

  const suffix = state.viewMode === 'tile' ? '-tiled' : '';
  const filename = result.fallbackUsed
    ? `penta-symmetry${suffix}-11x11-${effectiveDpi}dpi.png`
    : `penta-symmetry${suffix}-11x11-350dpi.png`;
  triggerBlobDownload(finalBlob, filename);
  onProgress?.(1);

  return {
    actualSize: result.actualSize,
    fallbackUsed: result.fallbackUsed,
    filename,
  };
}
