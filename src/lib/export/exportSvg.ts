import { blobToDataUrl, compressBlobForCloud } from '@/lib/engine/imageLoader';
import { getPentagonFrame, getPentagonLatticeMetrics } from '@/lib/engine/renderer';
import type { ImageTransform, StudioState, TileSettings } from '@/lib/engine/types';
import {
  EXPORT_PDF_PT,
  RENDER_ORDER,
  SECTION_IDS,
  type SectionId,
} from '@/lib/geometry/constants';
import {
  FUNDAMENTAL_DOMAINS,
  PENTAGON_OUTER_VERTICES,
  getSectionSvgPathD,
} from '@/lib/geometry/domains';
import { triggerBlobDownload } from './download';

export interface SvgSectionPayload {
  dataUrl?: string;
  width: number;
  height: number;
  transform: ImageTransform;
}

export interface BuildSvgOptions {
  backgroundColor: string;
  includeGuides?: boolean;
  sections: Partial<Record<SectionId, SvgSectionPayload>>;
  tile?: TileSettings;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Generates an Adobe Illustrator-compatible SVG (11×11 in / 792×792 pt)
 * with exact evenodd compound <clipPath> definitions for all 4 pentagon layers.
 * When `tile` is provided, emits a transparent-backed interlocking pentagon vector
 * <pattern> supporting negative gap overlap and rotation.
 */
export function buildSymmetrySvg(options: BuildSvgOptions): string {
  const size = EXPORT_PDF_PT; // 792 pt = 11 in
  const center = size / 2; // 396 pt
  const frame = getPentagonFrame(size, size, 0.45);
  const scale = frame.scale;
  const originX = frame.originX;
  const originY = frame.originY;

  const isLightBg =
    options.backgroundColor.toLowerCase() === '#ffffff' ||
    options.backgroundColor.toLowerCase() === '#f5f0e8';

  const clipDefs = SECTION_IDS.map((id) => {
    const d = getSectionSvgPathD(id, scale, originX, originY);
    return `    <clipPath id="clip-${id}" clipPathUnits="userSpaceOnUse">\n      <path d="${d}" clip-rule="evenodd" />\n    </clipPath>`;
  }).join('\n');

  const imageDefs: string[] = [];
  const layerGroups: string[] = [];

  for (const id of RENDER_ORDER) {
    const payload = options.sections[id];
    const domain = FUNDAMENTAL_DOMAINS[id];
    const d = getSectionSvgPathD(id, scale, originX, originY);

    if (payload?.dataUrl) {
      const bounds = domain.fitBounds;
      const cx = originX + (bounds.minX + bounds.width / 2) * scale;
      const cy = originY + (bounds.minY + bounds.height / 2) * scale;
      const boxW = bounds.width * scale;
      const boxH = bounds.height * scale;

      const imgRatio = payload.width / Math.max(1, payload.height);
      const boxRatio = boxW / Math.max(1e-6, boxH);
      let drawW = boxW;
      let drawH = boxH;
      if (imgRatio > boxRatio) {
        drawH = boxH;
        drawW = drawH * imgRatio;
      } else {
        drawW = boxW;
        drawH = drawW / Math.max(1e-6, imgRatio);
      }
      drawW *= 1.04;
      drawH *= 1.04;

      const tx = cx + payload.transform.offsetX * boxW;
      const ty = cy + payload.transform.offsetY * boxH;
      const rot = payload.transform.rotationDeg;
      const s = Math.max(0.25, payload.transform.scale);
      const imgTransform = `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${s.toFixed(4)})`;

      imageDefs.push(
        `    <image id="img-${id}" href="${escapeXml(payload.dataUrl)}" x="${(-drawW / 2).toFixed(2)}" y="${(-drawH / 2).toFixed(2)}" width="${drawW.toFixed(2)}" height="${drawH.toFixed(2)}" preserveAspectRatio="none" />`,
      );

      layerGroups.push(
        `  <g id="layer-${id}" data-name="${escapeXml(domain.psdName)}" clip-path="url(#clip-${id})">\n    <use href="#img-${id}" transform="${imgTransform}" />\n  </g>`,
      );
    } else {
      layerGroups.push(
        `  <g id="layer-${id}" data-name="${escapeXml(domain.psdName)}">\n    <path d="${d}" fill="${domain.color}" fill-rule="evenodd" />\n  </g>`,
      );
    }
  }

  let guidesGroup = '';
  if (options.includeGuides !== false && !options.tile) {
    const stroke = isLightBg ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.52)';
    const layerLines = SECTION_IDS.map((id) => {
      const d = getSectionSvgPathD(id, scale, originX, originY);
      return `    <path d="${d}" />`;
    }).join('\n');
    const outerPts = PENTAGON_OUTER_VERTICES.map(
      (p) => `${(originX + p.x * scale).toFixed(2)},${(originY + p.y * scale).toFixed(2)}`,
    ).join(' ');
    guidesGroup = `\n  <g id="layer-guides" data-name="Guides" fill="none" stroke="${stroke}" stroke-width="0.75" stroke-linejoin="round">\n${layerLines}\n    <polygon points="${outerPts}" stroke-width="1" />\n  </g>`;
  }

  const imageDefsBlock = imageDefs.length > 0 ? `\n${imageDefs.join('\n')}` : '';

  if (options.tile) {
    const { radius, dx, dy, invShiftY, isInterlocked, isMirror } = getPentagonLatticeMetrics(
      size,
      options.tile,
    );
    const motifScale = radius / scale;
    const patW = isInterlocked ? dx * 2 : dx;
    const patH = dy * 2;
    const xOffset = center + options.tile.offsetX * dx;
    const yOffset = center + options.tile.offsetY * dy;

    const patternTransformAttr =
      Math.abs(options.tile.rotationDeg) > 0.001
        ? ` patternTransform="rotate(${options.tile.rotationDeg.toFixed(2)} ${center} ${center})"`
        : '';

    // Include every lattice cell whose pentagon circle touches [0, patW] x [0, patH]
    // so negative-gap overlaps wrap seamlessly across periodic tile edges.
    const minRow = Math.floor((-radius * 1.4) / dy);
    const maxRow = Math.ceil((patH + radius * 1.4) / dy);
    const minCol = Math.floor((-radius * 1.4) / dx);
    const maxCol = Math.ceil((patW + radius * 1.4) / dx);

    const instances: string[] = [];
    for (let row = minRow; row <= maxRow; row++) {
      const rowBaseY = row * dy;
      const alignedOffsetX = !isInterlocked && Math.abs(row) % 2 === 1 ? dx / 2 : 0;
      const flipX = isMirror && Math.abs(row) % 2 === 1;

      for (let col = minCol; col <= maxCol; col++) {
        const inverted = isInterlocked && Math.abs(col) % 2 === 1;
        const cx = col * dx + alignedOffsetX;
        const cy = rowBaseY + (inverted ? invShiftY : 0);
        if (cx + radius < 0 || cx - radius > patW || cy + radius < 0 || cy - radius > patH) {
          continue;
        }
        const parts = [`translate(${cx.toFixed(3)} ${cy.toFixed(3)})`];
        if (inverted) parts.push('rotate(180)');
        if (flipX) parts.push('scale(-1 1)');
        instances.push(`      <use href="#penta-motif" transform="${parts.join(' ')}" />`);
      }
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="11in" height="11in" viewBox="0 0 ${size} ${size}">
  <title>Penta Symmetry Studio Pentagon Tiled Pattern (11x11 in)</title>
  <defs>
${clipDefs}${imageDefsBlock}
    <g id="penta-tile-unit">
${layerGroups.join('\n')}
    </g>
    <g id="penta-motif">
      <use href="#penta-tile-unit" transform="scale(${motifScale.toFixed(5)}) translate(${(-originX).toFixed(2)} ${(-originY).toFixed(2)})" />
    </g>
    <pattern id="penta-tile-pattern" patternUnits="userSpaceOnUse" x="${xOffset.toFixed(3)}" y="${yOffset.toFixed(3)}" width="${patW.toFixed(3)}" height="${patH.toFixed(3)}"${patternTransformAttr}>
${instances.join('\n')}
    </pattern>
  </defs>
  <g id="layer-tiled" data-name="Pentagon Tiled Pattern">
    <rect x="0" y="0" width="${size}" height="${size}" fill="${escapeXml(options.backgroundColor)}" />
    <rect x="0" y="0" width="${size}" height="${size}" fill="url(#penta-tile-pattern)" />
  </g>
</svg>
`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="11in" height="11in" viewBox="0 0 ${size} ${size}">
  <title>Penta Symmetry Studio Pattern (11x11 in)</title>
  <defs>
${clipDefs}${imageDefsBlock}
  </defs>
  <g id="layer-background" data-name="Background">
    <rect x="0" y="0" width="${size}" height="${size}" fill="${escapeXml(options.backgroundColor)}" />
  </g>
${layerGroups.join('\n')}${guidesGroup}
</svg>
`;
}

export async function exportSvg(
  state: StudioState,
  onProgress?: (progress: number) => void,
): Promise<{ filename: string }> {
  const sections: Partial<Record<SectionId, SvgSectionPayload>> = {};

  for (let i = 0; i < SECTION_IDS.length; i++) {
    const id = SECTION_IDS[i];
    const sec = state.sections[id];
    if (sec.asset?.sourceBlob) {
      const compressed = await compressBlobForCloud(sec.asset.sourceBlob, 1600, 0.9);
      const dataUrl = await blobToDataUrl(compressed);
      sections[id] = {
        dataUrl,
        width: sec.asset.width,
        height: sec.asset.height,
        transform: sec.transform,
      };
    } else if (sec.asset) {
      sections[id] = {
        width: sec.asset.width,
        height: sec.asset.height,
        transform: sec.transform,
      };
    }
    onProgress?.(((i + 1) / SECTION_IDS.length) * 0.85);
  }

  const svg = buildSymmetrySvg({
    backgroundColor: state.backgroundColor,
    includeGuides: state.showGuides,
    sections,
    tile: state.viewMode === 'tile' ? state.tile : undefined,
  });

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const filename =
    state.viewMode === 'tile'
      ? 'penta-symmetry-tiled-11x11.svg'
      : 'penta-symmetry-11x11.svg';
  triggerBlobDownload(blob, filename);
  onProgress?.(1);
  return { filename };
}
