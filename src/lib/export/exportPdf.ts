import {
  canvasToBlob,
  releaseRenderCanvas,
  renderHighResComposite,
} from '@/lib/engine/highResRenderer';
import type { StudioState } from '@/lib/engine/types';
import { EXPORT_DPI, EXPORT_PDF_PT, EXPORT_PX } from '@/lib/geometry/constants';
import { triggerBlobDownload } from './download';
import type { ExportResult } from './exportPng';

export async function exportPdf(
  state: StudioState,
  onProgress?: (progress: number) => void,
): Promise<ExportResult> {
  const [{ PDFDocument }, render] = await Promise.all([
    import('pdf-lib'),
    renderHighResComposite(state, {
      size: EXPORT_PX,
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
  const effectiveDpi = Math.round((render.actualSize / EXPORT_PX) * EXPORT_DPI);
  pdfDoc.setTitle('Penta Symmetry Studio Pattern (11x11 in)');
  pdfDoc.setCreator('Penta Symmetry Studio');
  pdfDoc.setProducer('pdf-lib');
  pdfDoc.setSubject(`11x11 inch pentagonal symmetry artwork at ${effectiveDpi} DPI`);

  const page = pdfDoc.addPage([EXPORT_PDF_PT, EXPORT_PDF_PT]);
  const embedded = await pdfDoc.embedJpg(jpegBytes);
  page.drawImage(embedded, {
    x: 0,
    y: 0,
    width: EXPORT_PDF_PT,
    height: EXPORT_PDF_PT,
  });

  const pdfBytes = await pdfDoc.save();
  const pdfBuffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength,
  ) as ArrayBuffer;
  const pdfBlob = new Blob([pdfBuffer], { type: 'application/pdf' });
  const suffix = state.viewMode === 'tile' ? '-tiled' : '';
  const filename = render.fallbackUsed
    ? `penta-symmetry${suffix}-11x11-${effectiveDpi}dpi.pdf`
    : `penta-symmetry${suffix}-11x11-350dpi.pdf`;

  triggerBlobDownload(pdfBlob, filename);
  onProgress?.(1);

  return {
    actualSize: render.actualSize,
    fallbackUsed: render.fallbackUsed,
    filename,
  };
}
