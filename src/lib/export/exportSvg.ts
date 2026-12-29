import { blobToDataUrl, compressBlobForCloud } from '@/lib/engine/imageLoader';
import type { ImageTransform, StudioState } from '@/lib/engine/types';
import {
  EXPORT_PDF_PT,
  RENDER_ORDER,
  SECTION_IDS,
  type SectionId,
} from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS, getSectionSvgPoints } from '@/lib/geometry/domains';
import { D5_TRANSFORMS, getSvgSymmetryTransform } from '@/lib/geometry/symmetry';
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
 * with explicit vector <clipPath> definitions and 10 D5 symmetry groups per layer.
 */
export function buildSymmetrySvg(options: BuildSvgOptions): string {
  const size = EXPORT_PDF_PT; // 792 pt = 11 in
  const center = size / 2; // 396 pt
  const scale = size / 2; // 396 pt = radius 1.0

  const isLightBg =
    options.backgroundColor.toLowerCase() === '#ffffff' ||
    options.backgroundColor.toLowerCase() === '#f5f0e8';

  const clipDefs = SECTION_IDS.map((id) => {
    const pts = getSectionSvgPoints(id, scale, center);
    return `    <clipPath id="clip-${id}">\n      <polygon points="${pts}" />\n    </clipPath>`;
  }).join('\n');

  const imageDefs: string[] = [];
  const layerGroups: string[] = [];

  for (const id of RENDER_ORDER) {
    const payload = options.sections[id];
    const domain = FUNDAMENTAL_DOMAINS[id];
    const pts = getSectionSvgPoints(id, scale, center);

    if (payload?.dataUrl) {
      const bounds = domain.fitBounds;
      const cx = center + (bounds.minX + bounds.width / 2) * scale;
      const cy = center + (bounds.minY + bounds.height / 2) * scale;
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
      drawW *= 1.06;
      drawH *= 1.06;

      const tx = cx + payload.transform.offsetX * boxW;
      const ty = cy + payload.transform.offsetY * boxH;
      const rot = payload.transform.rotationDeg;
      const s = Math.max(0.25, payload.transform.scale);
      const imgTransform = `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${s.toFixed(4)})`;

      imageDefs.push(
        `    <image id="img-${id}" href="${escapeXml(payload.dataUrl)}" x="${(-drawW / 2).toFixed(2)}" y="${(-drawH / 2).toFixed(2)}" width="${drawW.toFixed(2)}" height="${drawH.toFixed(2)}" preserveAspectRatio="none" />`,
      );

      const instances = D5_TRANSFORMS.map((t) => {
        const tf = getSvgSymmetryTransform(t, center, center);
        return `      <g transform="${tf}" clip-path="url(#clip-${id})">\n        <use href="#img-${id}" transform="${imgTransform}" />\n      </g>`;
      }).join('\n');

      layerGroups.push(`  <g id="layer-${id}" data-name="${escapeXml(domain.psdName)}">\n${instances}\n  </g>`);
    } else {
      const instances = D5_TRANSFORMS.map((t) => {
        const tf = getSvgSymmetryTransform(t, center, center);
        return `      <g transform="${tf}">\n        <polygon points="${pts}" fill="${domain.color}" fill-opacity="0.16" />\n      </g>`;
      }).join('\n');

      layerGroups.push(`  <g id="layer-${id}" data-name="${escapeXml(domain.psdName)}">\n${instances}\n  </g>`);
    }
  }

  let guidesGroup = '';
  if (options.includeGuides !== false) {
    const stroke = isLightBg ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.26)';
    const pathParts: string[] = [];
    for (const id of ['teal', 'red', 'purple'] as const) {
      for (const seg of FUNDAMENTAL_DOMAINS[id].guideSegments) {
        const x1 = (center + seg.a.x * scale).toFixed(2);
        const y1 = (center + seg.a.y * scale).toFixed(2);
        const x2 = (center + seg.b.x * scale).toFixed(2);
        const y2 = (center + seg.b.y * scale).toFixed(2);
        pathParts.push(`M${x1},${y1}L${x2},${y2}`);
      }
    }
    const d = pathParts.join(' ');
    const guideInstances = D5_TRANSFORMS.map((t) => {
      const tf = getSvgSymmetryTransform(t, center, center);
      return `      <path transform="${tf}" d="${d}" />`;
    }).join('\n');
    guidesGroup = `\n  <g id="layer-guides" data-name="Guides" fill="none" stroke="${stroke}" stroke-width="0.75" stroke-linecap="round" stroke-linejoin="round">\n${guideInstances}\n  </g>`;
  }

  const imageDefsBlock = imageDefs.length > 0 ? `\n${imageDefs.join('\n')}` : '';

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
  });

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const filename = 'penta-symmetry-11x11.svg';
  triggerBlobDownload(blob, filename);
  onProgress?.(1);
  return { filename };
}
