import { EXPORT_DPI, EXPORT_INCHES } from '@/lib/geometry/constants';

export type ExportOrientation = 'square' | 'portrait' | 'landscape';

export type ExportPresetId = '11x11' | '8x10' | '11x14' | '16x20' | '18x24' | 'custom';

export type ExportDpi = 150 | 300 | 350;

export const EXPORT_DPI_OPTIONS: readonly ExportDpi[] = [150, 300, 350];

export const EXPORT_PRESETS: readonly {
  id: Exclude<ExportPresetId, 'custom'>;
  shortIn: number;
  longIn: number;
  isSquare?: boolean;
}[] = [
  { id: '11x11', shortIn: 11, longIn: 11, isSquare: true },
  { id: '8x10', shortIn: 8, longIn: 10 },
  { id: '11x14', shortIn: 11, longIn: 14 },
  { id: '16x20', shortIn: 16, longIn: 20 },
  { id: '18x24', shortIn: 18, longIn: 24 },
];

/**
 * Returns preset chips with duplicate labels removed (e.g., Square mode hides `11x14`
 * because its short edge duplicates `11x11`).
 */
export function getVisibleExportPresets(orientation: ExportOrientation) {
  if (orientation !== 'square') return EXPORT_PRESETS;
  const seenSides = new Set<number>();
  return EXPORT_PRESETS.filter((preset) => {
    if (seenSides.has(preset.shortIn)) return false;
    seenSides.add(preset.shortIn);
    return true;
  });
}

export const MIN_EXPORT_INCHES = 1;
export const MAX_EXPORT_INCHES = 48;

export interface ExportSettings {
  presetId: ExportPresetId;
  orientation: ExportOrientation;
  widthIn: number;
  heightIn: number;
  dpi: ExportDpi;
}

export interface ResolvedExportSpec {
  widthIn: number;
  heightIn: number;
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
  dpi: ExportDpi;
  orientation: ExportOrientation;
  /** Short human label, e.g. `11×14"` */
  sizeLabel: string;
  /** Safe filename token, e.g. `11x14in` */
  filenameSize: string;
}

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  presetId: '11x11',
  orientation: 'square',
  widthIn: EXPORT_INCHES,
  heightIn: EXPORT_INCHES,
  dpi: EXPORT_DPI as ExportDpi,
};

function clampInches(value: number): number {
  if (!Number.isFinite(value)) return EXPORT_INCHES;
  return Math.max(MIN_EXPORT_INCHES, Math.min(MAX_EXPORT_INCHES, Math.round(value * 100) / 100));
}

function formatInches(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

export function inferOrientation(widthIn: number, heightIn: number): ExportOrientation {
  if (Math.abs(widthIn - heightIn) < 0.01) return 'square';
  return heightIn > widthIn ? 'portrait' : 'landscape';
}

export function getPresetDimensions(
  presetId: Exclude<ExportPresetId, 'custom'>,
  orientation: ExportOrientation,
): { widthIn: number; heightIn: number; orientation: ExportOrientation } {
  const preset = EXPORT_PRESETS.find((p) => p.id === presetId) ?? EXPORT_PRESETS[0];
  if (preset.isSquare || orientation === 'square') {
    return {
      widthIn: preset.shortIn,
      heightIn: preset.shortIn,
      orientation: 'square',
    };
  }
  if (orientation === 'portrait') {
    return {
      widthIn: preset.shortIn,
      heightIn: preset.longIn,
      orientation: 'portrait',
    };
  }
  return {
    widthIn: preset.longIn,
    heightIn: preset.shortIn,
    orientation: 'landscape',
  };
}

export function applyExportOrientation(
  current: ExportSettings,
  nextOrientation: ExportOrientation,
): ExportSettings {
  if (nextOrientation === 'square') {
    if (current.presetId !== 'custom') {
      return {
        ...current,
        presetId: '11x11',
        orientation: 'square',
        widthIn: 11,
        heightIn: 11,
      };
    }
    const side = Math.min(current.widthIn, current.heightIn);
    return {
      ...current,
      orientation: 'square',
      widthIn: side,
      heightIn: side,
    };
  }

  // Switching from square preset to portrait/landscape jumps to 11x14 (preserving 11").
  if (current.presetId === '11x11') {
    const dims = getPresetDimensions('11x14', nextOrientation);
    return { ...current, presetId: '11x14', ...dims };
  }

  if (current.presetId !== 'custom') {
    const dims = getPresetDimensions(current.presetId, nextOrientation);
    return { ...current, ...dims };
  }

  // Custom: swap sides if needed to match target orientation.
  const low = Math.min(current.widthIn, current.heightIn);
  const high = Math.max(current.widthIn, current.heightIn);
  if (Math.abs(low - high) < 0.01) {
    const taller = clampInches(low * 1.25);
    return {
      ...current,
      orientation: nextOrientation,
      widthIn: nextOrientation === 'portrait' ? low : taller,
      heightIn: nextOrientation === 'portrait' ? taller : low,
    };
  }
  return {
    ...current,
    orientation: nextOrientation,
    widthIn: nextOrientation === 'portrait' ? low : high,
    heightIn: nextOrientation === 'portrait' ? high : low,
  };
}

export function applyExportPreset(
  current: ExportSettings,
  presetId: ExportPresetId,
): ExportSettings {
  if (presetId === 'custom') {
    return { ...current, presetId: 'custom' };
  }
  if (presetId === '11x11') {
    return {
      ...current,
      presetId: '11x11',
      orientation: 'square',
      widthIn: 11,
      heightIn: 11,
    };
  }
  const dims = getPresetDimensions(presetId, current.orientation);
  return {
    ...current,
    presetId,
    ...dims,
  };
}

export function resolveExportSpec(settings: ExportSettings): ResolvedExportSpec {
  const widthIn = clampInches(settings.widthIn);
  const heightIn = clampInches(settings.heightIn);
  const widthPx = Math.max(100, Math.round(widthIn * settings.dpi));
  const heightPx = Math.max(100, Math.round(heightIn * settings.dpi));
  const widthPt = Math.round(widthIn * 72 * 100) / 100;
  const heightPt = Math.round(heightIn * 72 * 100) / 100;
  const orientation = inferOrientation(widthIn, heightIn);
  const wLabel = formatInches(widthIn);
  const hLabel = formatInches(heightIn);

  return {
    widthIn,
    heightIn,
    widthPx,
    heightPx,
    widthPt,
    heightPt,
    dpi: settings.dpi,
    orientation,
    sizeLabel: `${wLabel}×${hLabel}"`,
    filenameSize: `${wLabel}x${hLabel}in`,
  };
}

export const DEFAULT_EXPORT_SPEC: ResolvedExportSpec = resolveExportSpec(DEFAULT_EXPORT_SETTINGS);
