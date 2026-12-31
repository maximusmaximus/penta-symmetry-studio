import { SECTION_IDS, type SectionId } from '@/lib/geometry/constants';
import type { SectionAsset } from './types';

function loadHtmlImage(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = objectUrl;
  });
}

export async function loadImageFromBlob(blob: Blob, fileName: string): Promise<SectionAsset> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob);
        return {
          fileName,
          objectUrl,
          bitmap,
          width: bitmap.width,
          height: bitmap.height,
          sourceBlob: blob,
        };
      } catch {
        // Fallback to HTMLImageElement for formats/browsers where createImageBitmap fails.
      }
    }
    const img = await loadHtmlImage(objectUrl);
    return {
      fileName,
      objectUrl,
      bitmap: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      sourceBlob: blob,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export function disposeSectionAsset(asset: SectionAsset | null | undefined): void {
  if (!asset) return;
  if (typeof ImageBitmap !== 'undefined' && asset.bitmap instanceof ImageBitmap) {
    asset.bitmap.close();
  }
  if (asset.objectUrl) {
    URL.revokeObjectURL(asset.objectUrl);
  }
}

export async function compressBlobForCloud(
  blob: Blob,
  maxDimension = 1024,
  quality = 0.85,
): Promise<Blob> {
  const asset = await loadImageFromBlob(blob, 'resize.jpg');
  try {
    const scale = Math.min(1, maxDimension / Math.max(asset.width, asset.height));
    const width = Math.max(1, Math.round(asset.width * scale));
    const height = Math.max(1, Math.round(asset.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize canvas context');
    ctx.drawImage(asset.bitmap, 0, 0, width, height);
    const out = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image compression failed'))),
        'image/jpeg',
        quality,
      );
    });
    canvas.width = 0;
    canvas.height = 0;
    return out;
  } finally {
    disposeSectionAsset(asset);
  }
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

// Seeded PRNG for deterministic procedural starter textures.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PaletteConfig {
  bg: [string, string];
  accents: [string, string, string];
  stroke: string;
}

const DEMO_PALETTES: readonly Record<SectionId, PaletteConfig>[] = [
  {
    purple: { bg: ['#33286e', '#6E5CC0'], accents: ['#b4a6ff', '#8d7ae0', '#e3ddff'], stroke: 'rgba(255,255,255,0.22)' },
    gold: { bg: ['#7a520e', '#E0A22E'], accents: ['#ffd278', '#f2b646', '#fff3cf'], stroke: 'rgba(255,255,255,0.26)' },
    red: { bg: ['#731d27', '#D34754'], accents: ['#ff909b', '#e66370', '#ffd6da'], stroke: 'rgba(255,255,255,0.2)' },
    teal: { bg: ['#0c4a43', '#1B9488'], accents: ['#5ee6d2', '#2db3a5', '#c6f8ef'], stroke: 'rgba(255,255,255,0.18)' },
  },
  {
    purple: { bg: ['#1e1b4b', '#7c3aed'], accents: ['#a78bfa', '#38bdf8', '#c4b5fd'], stroke: 'rgba(255,255,255,0.24)' },
    gold: { bg: ['#713f12', '#eab308'], accents: ['#fef08a', '#f97316', '#ffffff'], stroke: 'rgba(255,255,255,0.2)' },
    red: { bg: ['#881337', '#e11d48'], accents: ['#fb7185', '#f59e0b', '#ffe4e6'], stroke: 'rgba(255,255,255,0.2)' },
    teal: { bg: ['#0c4a6e', '#14b8a6'], accents: ['#5eead4', '#6366f1', '#bae6fd'], stroke: 'rgba(255,255,255,0.18)' },
  },
  {
    purple: { bg: ['#4a044e', '#c026d3'], accents: ['#f0abfc', '#818cf8', '#fff1f2'], stroke: 'rgba(255,255,255,0.24)' },
    gold: { bg: ['#451a03', '#d97706'], accents: ['#fbbf24', '#facc15', '#fed7aa'], stroke: 'rgba(255,255,255,0.22)' },
    red: { bg: ['#4c0519', '#dc2626'], accents: ['#f87171', '#fb923c', '#fecaca'], stroke: 'rgba(255,255,255,0.22)' },
    teal: { bg: ['#022c22', '#059669'], accents: ['#34d399', '#22d3ee', '#a7f3d0'], stroke: 'rgba(255,255,255,0.2)' },
  },
];

function drawProceduralTexture(palette: PaletteConfig, seed: number, size = 512): HTMLCanvasElement {
  const rand = mulberry32(seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, palette.bg[0]);
  grad.addColorStop(1, palette.bg[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft layered radial blooms for luminous depth.
  for (let i = 0; i < 6; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.2 + rand() * 0.42);
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    const color = palette.accents[i % palette.accents.length];
    rg.addColorStop(0, `${color}cc`);
    rg.addColorStop(1, `${color}00`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);
  }

  // Crisp architectural bands & arcs.
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const isArc = rand() > 0.45;
    ctx.strokeStyle = i % 3 === 0 ? palette.stroke : `${palette.accents[i % palette.accents.length]}99`;
    ctx.lineWidth = 2 + rand() * 14;
    ctx.beginPath();
    if (isArc) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = size * (0.1 + rand() * 0.45);
      const start = rand() * Math.PI * 2;
      ctx.arc(cx, cy, r, start, start + Math.PI * (0.3 + rand() * 1.1));
    } else {
      ctx.moveTo(rand() * size, rand() * size);
      ctx.quadraticCurveTo(rand() * size, rand() * size, rand() * size, rand() * size);
    }
    ctx.stroke();
  }

  // Subtle geometric diamond facets.
  for (let i = 0; i < 5; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 18 + rand() * 68;
    const angle = rand() * Math.PI;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = `${palette.accents[i % palette.accents.length]}55`;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.65, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.65, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  return canvas;
}

export async function createDemoArtSet(seed = 1): Promise<Record<SectionId, SectionAsset>> {
  const paletteSet = DEMO_PALETTES[Math.abs(seed) % DEMO_PALETTES.length];
  const entries = await Promise.all(
    SECTION_IDS.map(async (id, idx) => {
      const canvas = drawProceduralTexture(paletteSet[id], seed * 1009 + (idx + 1) * 313, 512);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to generate demo texture'))),
          'image/jpeg',
          0.9,
        );
      });
      canvas.width = 0;
      canvas.height = 0;
      const asset = await loadImageFromBlob(blob, `${id}-demo-${seed}.jpg`);
      return [id, asset] as const;
    }),
  );

  return Object.fromEntries(entries) as Record<SectionId, SectionAsset>;
}
