import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_TRANSFORM, DEFAULT_TILE_SETTINGS } from '@/lib/engine/types';
import { registerDissectionModel } from '@/lib/geometry/models';
import { buildSymmetrySvg } from '../exportSvg';
import { injectJpegDpi } from '../jpgDpi';
import { crc32, injectPngDpi } from '../pngDpi';

function buildMinimalPng(): Uint8Array {
  // 8-byte signature + 25-byte IHDR + 12-byte IEND
  const out = new Uint8Array(8 + 25 + 12);
  out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  out.set([0, 0, 0, 13, 73, 72, 68, 82], 8);
  out.set([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0], 16);
  const ihdrCrc = crc32(out.subarray(12, 29));
  out[29] = (ihdrCrc >>> 24) & 0xff;
  out[30] = (ihdrCrc >>> 16) & 0xff;
  out[31] = (ihdrCrc >>> 8) & 0xff;
  out[32] = ihdrCrc & 0xff;
  out.set([0, 0, 0, 0, 73, 69, 78, 68, 0xae, 0x42, 0x60, 0x82], 33);
  return out;
}

describe('PNG DPI metadata injection', () => {
  it('inserts a valid 350 DPI pHYs chunk with correct CRC32', () => {
    const minimal = buildMinimalPng();
    const withDpi = injectPngDpi(minimal, 350);

    expect(withDpi.byteLength).toBe(minimal.byteLength + 21);

    const chunkType = String.fromCharCode(
      withDpi[37],
      withDpi[38],
      withDpi[39],
      withDpi[40],
    );
    expect(chunkType).toBe('pHYs');

    const ppmX =
      ((withDpi[41] << 24) >>> 0) +
      (withDpi[42] << 16) +
      (withDpi[43] << 8) +
      withDpi[44];
    expect(ppmX).toBe(13780);
    expect(withDpi[49]).toBe(1);

    const storedCrc =
      ((withDpi[50] << 24) >>> 0) +
      (withDpi[51] << 16) +
      (withDpi[52] << 8) +
      withDpi[53];
    expect(storedCrc).toBe(crc32(withDpi.subarray(37, 50)));
  });
});

describe('JPEG DPI metadata injection', () => {
  it('updates an existing JFIF APP0 header to 350 DPI', () => {
    const jpeg = new Uint8Array([
      0xff, 0xd8,
      0xff, 0xe0, 0x00, 0x10,
      0x4a, 0x46, 0x49, 0x46, 0x00,
      0x01, 0x01,
      0x00,
      0x00, 0x01, 0x00, 0x01,
      0x00, 0x00,
      0xff, 0xd9,
    ]);
    const stamped = injectJpegDpi(jpeg, 350);
    expect(stamped.byteLength).toBe(jpeg.byteLength);
    expect(stamped[13]).toBe(1);
    expect((stamped[14] << 8) + stamped[15]).toBe(350);
    expect((stamped[16] << 8) + stamped[17]).toBe(350);
  });

  it('inserts a JFIF APP0 header when missing', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x02, 0xff, 0xd9]);
    const stamped = injectJpegDpi(jpeg, 350);
    expect(stamped.byteLength).toBe(jpeg.byteLength + 18);
    expect(stamped[2]).toBe(0xff);
    expect(stamped[3]).toBe(0xe0);
    expect(stamped[13]).toBe(1);
    expect((stamped[14] << 8) + stamped[15]).toBe(350);
    expect((stamped[16] << 8) + stamped[17]).toBe(350);
  });
});

describe('SVG export builder', () => {
  it('generates valid 11x11 in (792x792 pt) SVG with evenodd compound clipPaths for all 4 layers', () => {
    const svg = buildSymmetrySvg({
      backgroundColor: '#0a0b0e',
      includeGuides: true,
      sections: {
        purple: {
          dataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
          width: 400,
          height: 400,
          transform: DEFAULT_IMAGE_TRANSFORM,
        },
      },
    });

    expect(svg).toContain('width="11in"');
    expect(svg).toContain('height="11in"');
    expect(svg).toContain('viewBox="0 0 792 792"');

    for (const id of ['purple', 'gold', 'red', 'teal']) {
      expect(svg).toContain(`id="clip-${id}"`);
      expect(svg).toContain(`id="layer-${id}"`);
    }

    expect(svg).toContain('clip-rule="evenodd"');
    expect(svg).toContain('<use href="#img-purple"');
  });

  it('wraps transparent pentagons in a vector <pattern> with X/Y overlap, stagger, and 4π/5 turn support', () => {
    for (const layout of ['interlock', 'aligned', 'mirror', 'turn'] as const) {
      const svg = buildSymmetrySvg({
        backgroundColor: '#0a0b0e',
        includeGuides: false,
        sections: {},
        tile: {
          ...DEFAULT_TILE_SETTINGS,
          layout,
          scale: 0.36,
          gapX: -0.3,
          gapY: -0.15,
          gapLinked: false,
          rowShift: 0.5,
          colShift: 0.1,
          rotationDeg: 25,
        },
      });
      expect(svg).not.toContain('penta-hex-clip');
      expect(svg).toContain('id="penta-tile-pattern"');
      expect(svg).toContain('fill="url(#penta-tile-pattern)"');
      expect(svg).toContain('patternTransform="rotate(25.00 396 396)"');
      expect(svg).toContain('<use href="#penta-motif"');
      if (layout === 'interlock' || layout === 'mirror') {
        expect(svg).toContain('rotate(180)');
      }
      if (layout === 'mirror') {
        expect(svg).toContain('scale(-1 1)');
      }
      if (layout === 'turn') {
        expect(svg).toContain('rotate(144)');
        expect(svg).toContain('rotate(288)');
      }
    }
  });

  it('respects custom portrait and landscape physical dimensions in SVG export', () => {
    const portrait = buildSymmetrySvg({
      backgroundColor: '#0a0b0e',
      includeGuides: false,
      sections: {},
      widthIn: 11,
      heightIn: 14,
    });
    expect(portrait).toContain('width="11in" height="14in" viewBox="0 0 792 1008"');

    const landscape = buildSymmetrySvg({
      backgroundColor: '#0a0b0e',
      includeGuides: false,
      sections: {},
      widthIn: 14,
      heightIn: 11,
    });
    expect(landscape).toContain('width="14in" height="11in" viewBox="0 0 1008 792"');
  });

  it('reuses a single base <path> and 6π/7 turn rotation for lazy-loaded heptagon SVGs', () => {
    registerDissectionModel({
      id: 'heptagon',
      sides: 7,
      angleDeg: -154.285714,
      pivot: [-0.1084709, -0.0247578],
      d: 'M-0.2 -0.2L0.2 -0.2L0.2 0.2L-0.2 0.2Z',
    });
    const svg = buildSymmetrySvg({
      modelId: 'heptagon',
      backgroundColor: '#0a0b0e',
      includeGuides: false,
      sections: {},
      tile: { ...DEFAULT_TILE_SETTINGS, layout: 'turn' },
    });
    expect(svg).toContain('id="poly-base"');
    expect(svg).toContain('<use href="#poly-base"');
    expect(svg).toContain('rotate(154.2857)');
  });
});
