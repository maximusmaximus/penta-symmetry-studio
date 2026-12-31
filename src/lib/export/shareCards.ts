import { POLYGON_MODELS } from '@/lib/geometry/models';
import type { PolygonModelId } from '@/lib/geometry/constants';

export interface ShareCardInput {
  previewSource: Blob | string;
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
 * - Cloud designs on Cloudflare Pages use `/s/<id>` for real edge-rendered OG / X.com tags.
 * - Cloud designs on GitHub Pages still provide `pages.dev/s/<id>` as the rich preview link
 *   (and `/?design=<id>` opens directly inside the active origin).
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

async function renderCard(
  input: ShareCardInput,
  width: number,
  height: number,
  variant: 'og' | 'x',
): Promise<Blob> {
  const loaded = await loadBitmap(input.previewSource);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not render share card.');

    const modelMeta = POLYGON_MODELS[input.modelId];

    // Deep atmospheric backdrop with subtle color glows echoing the 4 dissection layers.
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#090a0f');
    bgGrad.addColorStop(0.55, '#11131d');
    bgGrad.addColorStop(1, '#090b0f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const glowA = ctx.createRadialGradient(
      variant === 'og' ? width * 0.25 : width * 0.72,
      height * 0.45,
      20,
      variant === 'og' ? width * 0.25 : width * 0.72,
      height * 0.45,
      width * 0.42,
    );
    glowA.addColorStop(0, 'rgba(110, 92, 192, 0.26)');
    glowA.addColorStop(1, 'rgba(110, 92, 192, 0)');
    ctx.fillStyle = glowA;
    ctx.fillRect(0, 0, width, height);

    const glowB = ctx.createRadialGradient(
      variant === 'og' ? width * 0.88 : width * 0.14,
      height * 0.82,
      20,
      variant === 'og' ? width * 0.88 : width * 0.14,
      height * 0.82,
      width * 0.35,
    );
    glowB.addColorStop(0, 'rgba(27, 148, 136, 0.20)');
    glowB.addColorStop(1, 'rgba(27, 148, 136, 0)');
    ctx.fillStyle = glowB;
    ctx.fillRect(0, 0, width, height);

    // Subtle frame border.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 20, 20, width - 40, height - 40, 28);
    ctx.stroke();

    // Artwork square placement.
    const artSize = variant === 'og' ? 500 : 720;
    const artX = variant === 'og' ? 68 : width - artSize - 92;
    const artY = Math.round((height - artSize) / 2);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = input.backgroundColor || '#0a0b0e';
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 32);
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 32);
    ctx.clip();
    // Cover-fit source artwork inside the rounded square.
    const ratio = loaded.width / Math.max(1, loaded.height);
    let dw = artSize;
    let dh = artSize;
    if (ratio > 1) {
      dh = artSize;
      dw = artSize * ratio;
    } else {
      dw = artSize;
      dh = artSize / Math.max(1e-6, ratio);
    }
    ctx.drawImage(loaded.image, artX + (artSize - dw) / 2, artY + (artSize - dh) / 2, dw, dh);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 32);
    ctx.stroke();

    // Text column.
    const textX = variant === 'og' ? artX + artSize + 64 : 96;
    const textMaxW = variant === 'og' ? width - textX - 68 : artX - textX - 68;
    const brandY = variant === 'og' ? 112 : 158;

    drawMiniPentagonBrand(ctx, textX, brandY - 22, 34);
    ctx.font = variant === 'og'
      ? '600 22px system-ui, -apple-system, Segoe UI, sans-serif'
      : '600 26px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText('Penta Symmetry Studio', textX + 46, brandY + 3);

    // Title
    const titleFont = variant === 'og' ? 54 : 74;
    ctx.font = `700 ${titleFont}px system-ui, -apple-system, Segoe UI, sans-serif`;
    ctx.fillStyle = '#ffffff';
    const titleLines = wrapText(ctx, input.title, textMaxW, 3);
    let ty = variant === 'og' ? 236 : 330;
    const lineStep = variant === 'og' ? 64 : 86;
    for (const line of titleLines) {
      ctx.fillText(line, textX, ty);
      ty += lineStep;
    }

    // Creator handle
    const handle = input.authorUsername ? `@${input.authorUsername.replace(/^@+/, '')}` : 'Studio Creator';
    ctx.font = variant === 'og'
      ? '500 28px system-ui, -apple-system, Segoe UI, sans-serif'
      : '500 34px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = '#5ee6d2';
    ctx.fillText(handle, textX, ty + (variant === 'og' ? 14 : 24));

    // Symmetry badge pill
    const pillText = `${modelMeta.label} (${modelMeta.sides}) · ${modelMeta.rotationLabel}${input.tiled ? ' · Tiled' : ''}`;
    ctx.font = variant === 'og'
      ? '500 18px system-ui, -apple-system, Segoe UI, sans-serif'
      : '500 22px system-ui, -apple-system, Segoe UI, sans-serif';
    const pillPadX = variant === 'og' ? 18 : 22;
    const pillH = variant === 'og' ? 40 : 48;
    const pillW = Math.min(textMaxW, ctx.measureText(pillText).width + pillPadX * 2);
    const pillY = variant === 'og' ? height - 156 : height - 210;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    drawRoundedRect(ctx, textX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, textX, pillY, pillW, pillH, pillH / 2);
    ctx.stroke();

    ctx.fillStyle = '#d4d4d8';
    ctx.fillText(pillText, textX + pillPadX, pillY + (variant === 'og' ? 26 : 31));

    // Footer domain mark
    ctx.font = variant === 'og'
      ? '500 18px system-ui, -apple-system, Segoe UI, sans-serif'
      : '500 22px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillStyle = '#71717a';
    ctx.fillText('penta-symmetry-studio.pages.dev', textX, variant === 'og' ? height - 76 : height - 110);

    return await canvasToJpegBlob(canvas, 0.9);
  } finally {
    loaded.dispose();
  }
}

export async function generateShareCards(input: ShareCardInput): Promise<GeneratedShareCards> {
  const [ogBlob, xBlob] = await Promise.all([
    renderCard(input, OG_CARD_WIDTH, OG_CARD_HEIGHT, 'og'),
    renderCard(input, X_CARD_WIDTH, X_CARD_HEIGHT, 'x'),
  ]);
  return {
    ogBlob,
    xBlob,
    ogUrl: URL.createObjectURL(ogBlob),
    xUrl: URL.createObjectURL(xBlob),
  };
}
