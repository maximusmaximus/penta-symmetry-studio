import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_TRANSFORM } from '@/lib/engine/types';
import { buildSymmetrySvg } from '../exportSvg';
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

    // 21 bytes inserted (4 length + 4 type + 9 data + 4 CRC)
    expect(withDpi.byteLength).toBe(minimal.byteLength + 21);

    // Immediately after IHDR (offset 33)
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
    expect(ppmX).toBe(13780); // Math.round(350 / 0.0254)
    expect(withDpi[49]).toBe(1); // meters unit

    const storedCrc =
      ((withDpi[50] << 24) >>> 0) +
      (withDpi[51] << 16) +
      (withDpi[52] << 8) +
      withDpi[53];
    expect(storedCrc).toBe(crc32(withDpi.subarray(37, 50)));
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
});
