import {
  canvasToBlob,
  releaseRenderCanvas,
  renderHighResComposite,
} from '@/lib/engine/highResRenderer';
import type { StudioState } from '@/lib/engine/types';
import { triggerBlobDownload } from './download';
import { DEFAULT_EXPORT_SPEC, type ResolvedExportSpec } from './options';
import { injectPngDpi } from './pngDpi';

export interface ExportResult {
  actualWidth: number;
  actualHeight: number;
  effectiveDpi: number;
  fallbackUsed: boolean;
  filename: string;
}

export async function exportPng(
  state: StudioState,
  onProgress?: (progress: number) => void,
  spec: ResolvedExportSpec = DEFAULT_EXPORT_SPEC,
): Promise<ExportResult> {
  const result = await renderHighResComposite(state, {
    widthPx: spec.widthPx,
    heightPx: spec.heightPx,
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

  const effectiveDpi = Math.max(1, Math.round(result.actualWidth / spec.widthIn));
  const bytes = new Uint8Array(await rawBlob.arrayBuffer());
  const withDpi = injectPngDpi(bytes, effectiveDpi);
  const dpiBuffer = withDpi.buffer.slice(
    withDpi.byteOffset,
    withDpi.byteOffset + withDpi.byteLength,
  ) as ArrayBuffer;
  const finalBlob = new Blob([dpiBuffer], { type: 'image/png' });

  const suffix = state.viewMode === 'tile' ? '-tiled' : '';
  const filename = `penta-symmetry${suffix}-${spec.filenameSize}-${effectiveDpi}dpi.png`;
  triggerBlobDownload(finalBlob, filename);
  onProgress?.(1);

  return {
    actualWidth: result.actualWidth,
    actualHeight: result.actualHeight,
    effectiveDpi,
    fallbackUsed: result.fallbackUsed,
    filename,
  };
}
