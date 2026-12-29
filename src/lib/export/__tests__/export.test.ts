import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_TRANSFORM, DEFAULT_TILE_SETTINGS } from '@/lib/engine/types';
import { buildSymmetrySvg } from '../exportSvg';
import { injectJpegDpi } from '../jpgDpi';
import { crc32, injectPngDpi } from '../pngDpi';

function buildMinimalPng(): Uint8Array {
  // 8-byte signature + 25-byte IHDR + 12-byte IEND
  const out = new Uint8Array(8 + 25 + 12);
  out.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  // IHDR length = 13
  out.set([0, 0, 0, 13, 73, 72, 68, 82], 8);
  // width=1, height=1, bitDepth=8, colorType=2, compression=0, filter=0, interlace=0
  out.set([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0], 16);
  const ihdrCrc = crc32(out.subarray(12, 29));
  out[29] = (ihdrCrc >>> 24) & 0xff;
  out[30] = (ihdrCrc >>> 16) & 0xff;
  out[31] = (ihdrCrc >>> 8) & 0xff;
  out[32] = ihdrCrc & 0xff;
  // IEND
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
      0xff, 0xd8, // SOI
      0xff, 0xe0, 0x00, 0x10, // APP0, len=16
      0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
      0x01, 0x01, // v1.01
      0x00, // no units
      0x00, 0x01, 0x00, 0x01, // 1x1
      0x00, 0x00, // no thumbnail
      0xff, 0xd9, // EOI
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
  it('generates valid 11x11 in (792x792 pt) SVG with all clipPaths and 10 D5 groups per layer', () => {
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

    const useMatches = svg.match(/<use href="#img-purple"/g);
    expect(useMatches?.length).toBe(10);
  });

  it('wraps the motif in a vector <pattern> for grid, brick, and mirror tiling', () => {
    for (const layout of ['grid', 'brick', 'mirror'] as const) {
      const svg = buildSymmetrySvg({
        backgroundColor: '#0a0b0e',
        includeGuides: false,
        sections: {},
        tile: { ...DEFAULT_TILE_SETTINGS, layout, scale: 0.34, gap: 0.1, rotationDeg: 25 },
      });
      expect(svg).toContain('id="penta-tile-pattern"');
      expect(svg).toContain('fill="url(#penta-tile-pattern)"');
      expect(svg).toContain('patternTransform="rotate(25.00 396 396)"');
      if (layout === 'mirror') {
        expect(svg.match(/<use href="#penta-tile-unit"/g)?.length).toBe(4);
      } else if (layout === 'brick') {
        expect(svg.match(/<use href="#penta-tile-unit"/g)?.length).toBe(3);
      } else {
        expect(svg.match(/<use href="#penta-tile-unit"/g)?.length).toBe(1);
      }
    }
  });
});
