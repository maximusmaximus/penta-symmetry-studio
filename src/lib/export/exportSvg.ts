import { blobToDataUrl, compressBlobForCloud } from '@/lib/engine/imageLoader';
import {
  getPentagonFrame,
  getPentagonLatticeMetrics,
  getTileCellRotationDeg,
} from '@/lib/engine/renderer';
import type { ImageTransform, StudioState, TileSettings } from '@/lib/engine/types';
import { RENDER_ORDER, SECTION_IDS, type PolygonModelId, type SectionId } from '@/lib/geometry/constants';
import {
  FUNDAMENTAL_DOMAINS,
  getSectionSvgPathD,
} from '@/lib/geometry/domains';
import {
  POLYGON_MODELS,
  getLoadedDissectionModel,
  getLoadedLayerTransformAttr,
  loadDissectionModel,
} from '@/lib/geometry/models';
import { triggerBlobDownload } from './download';
import { DEFAULT_EXPORT_SPEC, type ResolvedExportSpec } from './options';

export interface SvgSectionPayload {
  dataUrl?: string;
  width: number;
  height: number;
  transform: ImageTransform;
}

export interface BuildSvgOptions {
  modelId?: PolygonModelId;
  backgroundColor: string;
  includeGuides?: boolean;
  sections: Partial<Record<SectionId, SvgSectionPayload>>;
  tile?: TileSettings;
  widthIn?: number;
  heightIn?: number;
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
 * Generates an Adobe Illustrator-compatible SVG sized to `widthIn × heightIn`
 * with exact evenodd compound <clipPath> definitions for all 4 pentagon layers.
 * When `tile` is provided, emits a transparent-backed interlocking pentagon vector
 * <pattern> supporting negative gap overlap and rotation.
 */
export function buildSymmetrySvg(options: BuildSvgOptions): string {
  const modelId: PolygonModelId = options.modelId ?? 'pentagon';
  const modelMeta = POLYGON_MODELS[modelId];
  const loadedModel = modelId !== 'pentagon' ? getLoadedDissectionModel(modelId) : null;
  const widthIn = options.widthIn ?? DEFAULT_EXPORT_SPEC.widthIn;
  const heightIn = options.heightIn ?? DEFAULT_EXPORT_SPEC.heightIn;
  const widthPt = Math.round(widthIn * 72 * 100) / 100;
  const heightPt = Math.round(heightIn * 72 * 100) / 100;
  const minPt = Math.min(widthPt, heightPt);
  const centerX = widthPt / 2;
  const centerY = heightPt / 2;
  const frame = getPentagonFrame(widthPt, heightPt, 0.44, modelId);
  const scale = frame.scale;
  const originX = frame.originX;
  const originY = frame.originY;

  const isLightBg =
    options.backgroundColor.toLowerCase() === '#ffffff' ||
    options.backgroundColor.toLowerCase() === '#f5f0e8';

  const basePolyDef = loadedModel
    ? `    <path id="poly-base" d="${loadedModel.d}" />\n`
    : '';

  const clipDefs = SECTION_IDS.map((id) => {
    if (loadedModel) {
      const xf = getLoadedLayerTransformAttr(loadedModel, id, originX, originY, scale);
      return `    <clipPath id="clip-${id}" clipPathUnits="userSpaceOnUse">\n      <use href="#poly-base" transform="${xf}" clip-rule="evenodd" />\n    </clipPath>`;
    }
    const d = getSectionSvgPathD(id, scale, originX, originY);
    return `    <clipPath id="clip-${id}" clipPathUnits="userSpaceOnUse">\n      <path d="${d}" clip-rule="evenodd" />\n    </clipPath>`;
  }).join('\n');

  const imageDefs: string[] = [];
  const layerGroups: string[] = [];

  for (const id of RENDER_ORDER) {
    const payload = options.sections[id];
    const domain = FUNDAMENTAL_DOMAINS[id];

    if (payload?.dataUrl) {
      const bounds = modelMeta.bounds;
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
    } else if (loadedModel) {
      const xf = getLoadedLayerTransformAttr(loadedModel, id, originX, originY, scale);
      layerGroups.push(
        `  <g id="layer-${id}" data-name="${escapeXml(domain.psdName)}">\n    <use href="#poly-base" transform="${xf}" fill="${domain.color}" fill-rule="evenodd" />\n  </g>`,
      );
    } else {
      const d = getSectionSvgPathD(id, scale, originX, originY);
      layerGroups.push(
        `  <g id="layer-${id}" data-name="${escapeXml(domain.psdName)}">\n    <path d="${d}" fill="${domain.color}" fill-rule="evenodd" />\n  </g>`,
      );
    }
  }

  let guidesGroup = '';
  if (options.includeGuides !== false && !options.tile) {
    const stroke = isLightBg ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.52)';
    const layerLines =
      modelId === 'pentagon'
        ? SECTION_IDS.map((id) => {
            const d = getSectionSvgPathD(id, scale, originX, originY);
            return `    <path d="${d}" />\n`;
          }).join('')
        : '';
    const outerPts = modelMeta.outerVertices
      .map((p) => `${(originX + p.x * scale).toFixed(2)},${(originY + p.y * scale).toFixed(2)}`)
      .join(' ');
    guidesGroup = `\n  <g id="layer-guides" data-name="Guides" fill="none" stroke="${stroke}" stroke-width="0.75" stroke-linejoin="round">\n${layerLines}    <polygon points="${outerPts}" stroke-width="1" />\n  </g>`;
  }

  const imageDefsBlock = imageDefs.length > 0 ? `\n${imageDefs.join('\n')}` : '';

  if (options.tile) {
    const {
      radius,
      dx,
      dy,
      invShiftY,
      rowShiftPx,
      colShiftPx,
      periodCols,
      periodRows,
      isMirror,
    } = getPentagonLatticeMetrics(minPt, options.tile, modelId);
    const motifScale = radius / scale;
    const patW = dx * periodCols;
    const patH = dy * periodRows;
    const xOffset = centerX + options.tile.offsetX * dx;
    const yOffset = centerY + options.tile.offsetY * dy;

    const patternTransformAttr =
      Math.abs(options.tile.rotationDeg) > 0.001
        ? ` patternTransform="rotate(${options.tile.rotationDeg.toFixed(2)} ${centerX} ${centerY})"`
        : '';

    const minRow = Math.floor((-radius * 1.4) / dy) - 1;
    const maxRow = Math.ceil((patH + radius * 1.4) / dy) + 1;
    const minCol = Math.floor((-radius * 1.4) / dx) - 1;
    const maxCol = Math.ceil((patW + radius * 1.4) / dx) + 1;

    const instances: string[] = [];
    for (let row = minRow; row <= maxRow; row++) {
      const isOddRow = Math.abs(row) % 2 === 1;
      const rowBaseY = row * dy;
      const oddRowOffsetX = isOddRow ? rowShiftPx : 0;
      const flipX = isMirror && isOddRow;

      for (let col = minCol; col <= maxCol; col++) {
        const isOddCol = Math.abs(col) % 2 === 1;
        const angleDeg = getTileCellRotationDeg(options.tile.layout, col, row, modelId);
        const cx = col * dx + oddRowOffsetX;
        const cy = rowBaseY + (isOddCol ? invShiftY + colShiftPx : 0);
        if (cx + radius < 0 || cx - radius > patW || cy + radius < 0 || cy - radius > patH) {
          continue;
        }
        const parts = [`translate(${cx.toFixed(3)} ${cy.toFixed(3)})`];
        if (angleDeg !== 0) parts.push(`rotate(${angleDeg.toFixed(4).replace(/\.?0+$/, '')})`);
        if (flipX) parts.push('scale(-1 1)');
        instances.push(`      <use href="#penta-motif" transform="${parts.join(' ')}" />`);
      }
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${widthIn}in" height="${heightIn}in" viewBox="0 0 ${widthPt} ${heightPt}">
  <title>Penta Symmetry Studio ${modelMeta.label} Tiled Pattern (${widthIn}x${heightIn} in)</title>
  <defs>
${basePolyDef}${clipDefs}${imageDefsBlock}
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
  <g id="layer-tiled" data-name="${modelMeta.label} Tiled Pattern">
    <rect x="0" y="0" width="${widthPt}" height="${heightPt}" fill="${escapeXml(options.backgroundColor)}" />
    <rect x="0" y="0" width="${widthPt}" height="${heightPt}" fill="url(#penta-tile-pattern)" />
  </g>
</svg>
`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${widthIn}in" height="${heightIn}in" viewBox="0 0 ${widthPt} ${heightPt}">
  <title>Penta Symmetry Studio ${modelMeta.label} Pattern (${widthIn}x${heightIn} in)</title>
  <defs>
${basePolyDef}${clipDefs}${imageDefsBlock}
  </defs>
  <g id="layer-background" data-name="Background">
    <rect x="0" y="0" width="${widthPt}" height="${heightPt}" fill="${escapeXml(options.backgroundColor)}" />
  </g>
${layerGroups.join('\n')}${guidesGroup}
</svg>
`;
}

export async function exportSvg(
  state: StudioState,
  onProgress?: (progress: number) => void,
  spec: ResolvedExportSpec = DEFAULT_EXPORT_SPEC,
): Promise<{ filename: string }> {
  if (state.modelId !== 'pentagon') {
    await loadDissectionModel(state.modelId);
  }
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
    modelId: state.modelId,
    backgroundColor: state.backgroundColor,
    includeGuides: state.showGuides,
    sections,
    tile: state.viewMode === 'tile' ? state.tile : undefined,
    widthIn: spec.widthIn,
    heightIn: spec.heightIn,
  });

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const suffix = state.viewMode === 'tile' ? '-tiled' : '';
  const modelPrefix = state.modelId === 'pentagon' ? 'penta' : state.modelId;
  const filename = `${modelPrefix}-symmetry${suffix}-${spec.filenameSize}.svg`;
  triggerBlobDownload(blob, filename);
  onProgress?.(1);
  return { filename };
}
