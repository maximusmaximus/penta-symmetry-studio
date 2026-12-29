import {
  canvasToBlob,
  releaseRenderCanvas,
  renderHighResComposite,
} from '@/lib/engine/highResRenderer';
import type { StudioState } from '@/lib/engine/types';
import { triggerBlobDownload } from './download';
import type { ExportResult } from './exportPng';
import { DEFAULT_EXPORT_SPEC, type ResolvedExportSpec } from './options';

export async function exportPdf(
  state: StudioState,
  onProgress?: (progress: number) => void,
  spec: ResolvedExportSpec = DEFAULT_EXPORT_SPEC,
): Promise<ExportResult> {
  const [{ PDFDocument }, render] = await Promise.all([
    import('pdf-lib'),
    renderHighResComposite(state, {
      widthPx: spec.widthPx,
      heightPx: spec.heightPx,
      transparent: false,
      includeGuides: false,
      onProgress,
    }),
  ]);

  let jpegBytes: Uint8Array;
  try {
    const jpegBlob = await canvasToBlob(render.canvas, 'image/jpeg', 0.92);
    jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  } finally {
    releaseRenderCanvas(render.canvas);
  }

  const pdfDoc = await PDFDocument.create();
  const effectiveDpi = Math.max(1, Math.round(render.actualWidth / spec.widthIn));
  pdfDoc.setTitle(`Penta Symmetry Studio Pattern (${spec.sizeLabel})`);
  pdfDoc.setCreator('Penta Symmetry Studio');
  pdfDoc.setProducer('pdf-lib');
  pdfDoc.setSubject(`${spec.widthIn}x${spec.heightIn} inch pentagonal symmetry artwork at ${effectiveDpi} DPI`);

  const page = pdfDoc.addPage([spec.widthPt, spec.heightPt]);
  const embedded = await pdfDoc.embedJpg(jpegBytes);
  page.drawImage(embedded, {
    x: 0,
    y: 0,
    width: spec.widthPt,
    height: spec.heightPt,
  });

  const pdfBytes = await pdfDoc.save();
  const pdfBuffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength,
  ) as ArrayBuffer;
  const pdfBlob = new Blob([pdfBuffer], { type: 'application/pdf' });
  const suffix = state.viewMode === 'tile' ? '-tiled' : '';
  const filename = `penta-symmetry${suffix}-${spec.filenameSize}-${effectiveDpi}dpi.pdf`;

  triggerBlobDownload(pdfBlob, filename);
  onProgress?.(1);

  return {
    actualWidth: render.actualWidth,
    actualHeight: render.actualHeight,
    effectiveDpi,
    fallbackUsed: render.fallbackUsed,
    filename,
  };
}
