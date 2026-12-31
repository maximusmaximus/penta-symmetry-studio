import { POLYGON_MODELS } from '@/lib/geometry/models';
import type { PolygonModelId } from '@/lib/geometry/constants';

export interface ShareCardInput {
  /** Primary preview image (used as fallback for both background and shape). */
  previewSource: Blob | string;
  /** Full tiled pattern image rendered edge-to-edge behind the card text and shape. */
  backgroundSource?: Blob | string;
  /** Original single (non-tiled) core polygon shape displayed prominently on the card. */
  shapeSource?: Blob | string;
  title: string;
  authorUsername: string;
  modelId: PolygonModelId;
  tiled: boolean;
  backgroundColor: string;
}

export interface GeneratedShareCards {
  ogBlob: Blob;
  xBlob: Blob;
  ogUrl: string;
  xUrl: string;
}

export const OG_CARD_WIDTH = 1200;
export const OG_CARD_HEIGHT = 630;
export const X_CARD_WIDTH = 1600;
export const X_CARD_HEIGHT = 900;

export const CLOUDFLARE_PUBLIC_ORIGIN = 'https://penta-symmetry-studio.pages.dev';

/**
 * Builds the canonical public profile URL served at the edge by `functions/u/[username].ts`.
 */
export function buildProfileUrl(usernameLower: string): string {
  return `${CLOUDFLARE_PUBLIC_ORIGIN}/u/${encodeURIComponent(usernameLower.toLowerCase())}`;
}

/**
 * Builds the canonical share URL for a saved design.
 * - Cloud designs use Cloudflare Pages `/s/<id>` for real edge-rendered OG / X.com tags.
 * - `directUrl` opens `/?design=<id>` directly inside the active origin.
 */
export function buildShareUrls(
  designId: string,
  storageMode: 'cloud' | 'local' | 'demo',
  currentOrigin?: string,
  basePath = '',
): { directUrl: string; ogShareUrl: string } {
  const cleanOrigin = (currentOrigin || CLOUDFLARE_PUBLIC_ORIGIN).replace(/\/+$/, '');
  const cleanBase = basePath.replace(/\/+$/, '');
  const encodedId = encodeURIComponent(designId);
  const directUrl = `${cleanOrigin}${cleanBase}/?design=${encodedId}`;
  const ogShareUrl =
    storageMode === 'cloud' ? `${CLOUDFLARE_PUBLIC_ORIGIN}/s/${encodedId}` : directUrl;
  return { directUrl, ogShareUrl };
}

function loadBitmap(source: Blob | string): Promise<{
  image: HTMLImageElement | ImageBitmap;
  width: number;
  height: number;
  dispose: () => void;
}> {
  if (source instanceof Blob && typeof createImageBitmap === 'function') {
    return createImageBitmap(source).then((bmp) => ({
      image: bmp,
      width: bmp.width,
      height: bmp.height,
      dispose: () => bmp.close(),
    }));
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const objectUrl = source instanceof Blob ? URL.createObjectURL(source) : null;
    img.onload = () => {
      resolve({
        image: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        dispose: () => {
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        },
      });
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not load preview for share card.'));
    };
    img.src = objectUrl ?? (source as string);
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Untitled Pattern'];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  const last = lines.length - 1;
  if (last >= 0 && ctx.measureText(lines[last]).width > maxWidth) {
    let trimmed = lines[last];
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    lines[last] = `${trimmed}...`;
  }
  return lines;
}

function drawMiniPentagonBrand(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const s = size / 24;
  const poly = (pts: readonly [number, number][], fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + pts[0][0] * s, y + pts[0][1] * s);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(x + pts[i][0] * s, y + pts[i][1] * s);
    }
    ctx.closePath();
    ctx.fill();
  };
  poly([[12, 2], [21.5, 8.9], [17.9, 20.1], [6.1, 20.1], [2.5, 8.9]], '#1B9488');
  poly([[12, 2], [12, 12], [2.5, 8.9]], '#6E5CC0');
  poly([[12, 2], [21.5, 8.9], [12, 12]], '#E0A22E');
  poly([[12, 12], [21.5, 8.9], [17.9, 20.1]], '#D34754');
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode share card.'))),
      'image/jpeg',
      quality,
    );
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | ImageBitmap,
  srcW: number,
  srcH: number,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const srcRatio = srcW / Math.max(1, srcH);
  const dstRatio = w / Math.max(1, h);
  let dw = w;
  let dh = h;
  if (srcRatio > dstRatio) {
    dh = h;
    dw = h * srcRatio;
  } else {
    dw = w;
    dh = w / Math.max(1e-6, srcRatio);
  }
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

async function renderCard(
  input: ShareCardInput,
  width: number,
  height: number,
  variant: 'og' | 'x',
): Promise<Blob> {
  const bgSource = input.backgroundSource ?? input.previewSource;
  const shapeSource = input.shapeSource ?? input.previewSource;
  const sameSource = bgSource === shapeSource;

  const bgLoaded = await loadBitmap(bgSource);
  const shapeLoaded = sameSource ? bgLoaded : await loadBitmap(shapeSource);

  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not render share card.');

    const modelMeta = POLYGON_MODELS[input.modelId];

    // 1. Base solid fill + full-bleed pattern covering the entire share card background.
    ctx.fillStyle = input.backgroundColor || '#090a0f';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    drawCoverImage(ctx, bgLoaded.image, bgLoaded.width, bgLoaded.height, 0, 0, width, height);
    ctx.restore();

    // 2. Layered atmospheric dark scrim so the full pattern stays rich and visible
    //    while text on the left maintains high contrast and legibility.
    const scrimH = ctx.createLinearGradient(0, 0, width, 0);
    scrimH.addColorStop(0, 'rgba(6, 7, 12, 0.90)');
    scrimH.addColorStop(0.42, 'rgba(6, 7, 12, 0.80)');
    scrimH.addColorStop(0.66, 'rgba(6, 7, 12, 0.42)');
    scrimH.addColorStop(1, 'rgba(6, 7, 12, 0.28)');
    ctx.fillStyle = scrimH;
    ctx.fillRect(0, 0, width, height);

    const scrimV = ctx.createLinearGradient(0, 0, 0, height);
    scrimV.addColorStop(0, 'rgba(6, 7, 12, 0.34)');
    scrimV.addColorStop(0.25, 'rgba(6, 7, 12, 0.08)');
    scrimV.addColorStop(0.75, 'rgba(6, 7, 12, 0.14)');
    scrimV.addColorStop(1, 'rgba(6, 7, 12, 0.48)');
    ctx.fillStyle = scrimV;
    ctx.fillRect(0, 0, width, height);

    // Subtle glass inner frame border.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 20, 20, width - 40, height - 40, 28);
    ctx.stroke();

    // 3. Original single shape showcased prominently on the right.
    const artSize = variant === 'og' ? 430 : 610;
    const artX = width - artSize - (variant === 'og' ? 68 : 96);
    const artY = Math.round((height - artSize) / 2);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 46;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = input.backgroundColor || '#0a0b0e';
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 34);
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 34);
    ctx.clip();
    drawCoverImage(
      ctx,
      shapeLoaded.image,
      shapeLoaded.width,
      shapeLoaded.height,
      artX,
      artY,
      artSize,
      artSize,
    );
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 34);
    ctx.stroke();

    // 4. Legible text column on the left with subtle drop shadow against the pattern.
    const textX = variant === 'og' ? 68 : 96;
    const textMaxW = artX - textX - 56;
    const brandY = variant === 'og' ? 104 : 148;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 2;

    drawMiniPentagonBrand(ctx, textX, brandY - 22, 34);
    ctx.font = variant === 'og'
      ? '600 22px system-ui, -apple-system, Segoe UI, sans-serif'
      : '600 26px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = '#f4f4f5';
    ctx.fillText('Penta Symmetry Studio', textX + 46, brandY + 3);

    // Title
    const titleFont = variant === 'og' ? 54 : 74;
    ctx.font = `700 ${titleFont}px system-ui, -apple-system, Segoe UI, sans-serif`;
    ctx.fillStyle = '#ffffff';
    const titleLines = wrapText(ctx, input.title, textMaxW, 3);
    let ty = variant === 'og' ? 232 : 326;
    const lineStep = variant === 'og' ? 64 : 86;
    for (const line of titleLines) {
      ctx.fillText(line, textX, ty);
      ty += lineStep;
    }

    // Creator handle
    const handle = input.authorUsername ? `@${input.authorUsername.replace(/^@+/, '')}` : 'Studio Creator';
    ctx.font = variant === 'og'
      ? '600 28px system-ui, -apple-system, Segoe UI, sans-serif'
      : '600 34px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = '#5ee6d2';
    ctx.fillText(handle, textX, ty + (variant === 'og' ? 16 : 24));

    ctx.restore();

    // Symmetry badge pill with solid dark glass backdrop for crisp legibility.
    const pillText = `${modelMeta.label} (${modelMeta.sides}) · ${modelMeta.rotationLabel}${input.tiled ? ' · Tiled' : ''}`;
    ctx.font = variant === 'og'
      ? '500 18px system-ui, -apple-system, Segoe UI, sans-serif'
      : '500 22px system-ui, -apple-system, Segoe UI, sans-serif';
    const pillPadX = variant === 'og' ? 18 : 22;
    const pillH = variant === 'og' ? 40 : 48;
    const pillW = Math.min(textMaxW, ctx.measureText(pillText).width + pillPadX * 2);
    const pillY = variant === 'og' ? height - 154 : height - 208;

    ctx.fillStyle = 'rgba(9, 10, 15, 0.72)';
    drawRoundedRect(ctx, textX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, textX, pillY, pillW, pillH, pillH / 2);
    ctx.stroke();

    ctx.fillStyle = '#f4f4f5';
    ctx.fillText(pillText, textX + pillPadX, pillY + (variant === 'og' ? 26 : 31));

    // Footer domain mark
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 12;
    ctx.font = variant === 'og'
      ? '500 18px system-ui, -apple-system, Segoe UI, sans-serif'
      : '500 22px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = '#d4d4d8';
    ctx.fillText('penta-symmetry-studio.pages.dev', textX, variant === 'og' ? height - 74 : height - 108);
    ctx.restore();

    return await canvasToJpegBlob(canvas, 0.9);
  } finally {
    bgLoaded.dispose();
    if (!sameSource) {
      shapeLoaded.dispose();
    }
  }
}

export async function generateOgShareCard(input: ShareCardInput): Promise<{ ogBlob: Blob; ogUrl: string }> {
  const ogBlob = await renderCard(input, OG_CARD_WIDTH, OG_CARD_HEIGHT, 'og');
  return { ogBlob, ogUrl: URL.createObjectURL(ogBlob) };
}

export async function generateXShareCard(input: ShareCardInput): Promise<{ xBlob: Blob; xUrl: string }> {
  const xBlob = await renderCard(input, X_CARD_WIDTH, X_CARD_HEIGHT, 'x');
  return { xBlob, xUrl: URL.createObjectURL(xBlob) };
}

export async function generateShareCards(input: ShareCardInput): Promise<GeneratedShareCards> {
  const [og, x] = await Promise.all([
    generateOgShareCard(input),
    generateXShareCard(input),
  ]);
  return {
    ogBlob: og.ogBlob,
    xBlob: x.xBlob,
    ogUrl: og.ogUrl,
    xUrl: x.xUrl,
  };
}
