import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPORT_SETTINGS,
  applyExportOrientation,
  applyExportPreset,
  getVisibleExportPresets,
  resolveExportSpec,
} from '../options';

describe('export dimensions and orientation options', () => {
  it('defaults to 11x11 inches @ 350 DPI (3850x3850 px, 792x792 pt)', () => {
    const spec = resolveExportSpec(DEFAULT_EXPORT_SETTINGS);
    expect(spec.orientation).toBe('square');
    expect(spec.widthIn).toBe(11);
    expect(spec.heightIn).toBe(11);
    expect(spec.widthPx).toBe(3850);
    expect(spec.heightPx).toBe(3850);
    expect(spec.widthPt).toBe(792);
    expect(spec.heightPt).toBe(792);
    expect(spec.sizeLabel).toBe('11×11"');
    expect(spec.filenameSize).toBe('11x11in');
  });

  it('flips preset dimensions cleanly between Portrait and Landscape and back to Square', () => {
    const portrait = applyExportOrientation(DEFAULT_EXPORT_SETTINGS, 'portrait');
    expect(portrait.presetId).toBe('11x14');
    expect(portrait.widthIn).toBe(11);
    expect(portrait.heightIn).toBe(14);
    expect(portrait.orientation).toBe('portrait');

    const landscape = applyExportOrientation(portrait, 'landscape');
    expect(landscape.widthIn).toBe(14);
    expect(landscape.heightIn).toBe(11);
    expect(landscape.orientation).toBe('landscape');

    const poster = applyExportPreset(landscape, '8x10');
    expect(poster.widthIn).toBe(10);
    expect(poster.heightIn).toBe(8);
    expect(poster.orientation).toBe('landscape');

    const square = applyExportOrientation(poster, 'square');
    expect(square.presetId).toBe('11x11');
    expect(square.widthIn).toBe(11);
    expect(square.heightIn).toBe(11);
    expect(square.orientation).toBe('square');
  });

  it('handles custom dimensions and swaps sides cleanly when changing orientation', () => {
    const custom = {
      ...DEFAULT_EXPORT_SETTINGS,
      presetId: 'custom' as const,
      orientation: 'portrait' as const,
      widthIn: 9,
      heightIn: 16,
      dpi: 300 as const,
    };
    const spec = resolveExportSpec(custom);
    expect(spec.widthPx).toBe(2700);
    expect(spec.heightPx).toBe(4800);
    expect(spec.widthPt).toBe(648);
    expect(spec.heightPt).toBe(1152);

    const flipped = applyExportOrientation(custom, 'landscape');
    expect(flipped.widthIn).toBe(16);
    expect(flipped.heightIn).toBe(9);
  });

  it('deduplicates Square dimension presets and keeps square selections square', () => {
    const squarePresets = getVisibleExportPresets('square');
    const labels = squarePresets.map((p) => `${p.shortIn}x${p.shortIn}`);
    expect(labels).toEqual(['11x11', '8x8', '16x16', '18x18']);
    expect(new Set(labels).size).toBe(labels.length);

    const eightSquare = applyExportPreset(DEFAULT_EXPORT_SETTINGS, '8x10');
    expect(eightSquare.orientation).toBe('square');
    expect(eightSquare.widthIn).toBe(8);
    expect(eightSquare.heightIn).toBe(8);
  });
});
