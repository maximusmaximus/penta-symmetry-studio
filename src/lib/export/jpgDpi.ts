// Pure TypeScript JFIF APP0 DPI density writer (sets physical DPI metadata without re-encoding).

/**
 * Stamps Xdensity/Ydensity = dpi (units = inches) into a JPEG buffer's JFIF APP0 segment.
 * Updates an existing JFIF APP0 marker in-place, or inserts one immediately after SOI (0xFFD8).
 */
export function injectJpegDpi(jpegBytes: Uint8Array, dpi: number): Uint8Array {
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    return jpegBytes;
  }

  const clampedDpi = Math.max(1, Math.min(65535, Math.round(dpi)));

  // Check if a JFIF APP0 segment immediately follows SOI: FF E0 [lenH lenL] 'J' 'F' 'I' 'F' 0x00 ...
  const hasJfif =
    jpegBytes.length >= 20 &&
    jpegBytes[2] === 0xff &&
    jpegBytes[3] === 0xe0 &&
    jpegBytes[6] === 0x4a && // J
    jpegBytes[7] === 0x46 && // F
    jpegBytes[8] === 0x49 && // I
    jpegBytes[9] === 0x46 && // F
    jpegBytes[10] === 0x00;

  if (hasJfif) {
    const out = new Uint8Array(jpegBytes);
    out[13] = 1; // units = dots per inch
    out[14] = (clampedDpi >>> 8) & 0xff;
    out[15] = clampedDpi & 0xff;
    out[16] = (clampedDpi >>> 8) & 0xff;
    out[17] = clampedDpi & 0xff;
    return out;
  }

  // Build standard 18-byte JFIF 1.01 APP0 segment.
  const app0 = new Uint8Array([
    0xff, 0xe0, // APP0 marker
    0x00, 0x10, // length = 16 bytes
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // version 1.01
    0x01, // units = DPI
    (clampedDpi >>> 8) & 0xff, clampedDpi & 0xff, // Xdensity
    (clampedDpi >>> 8) & 0xff, clampedDpi & 0xff, // Ydensity
    0x00, 0x00, // thumbnail 0x0
  ]);

  const out = new Uint8Array(jpegBytes.length + app0.length);
  out.set(jpegBytes.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(jpegBytes.subarray(2), 2 + app0.length);
  return out;
}
