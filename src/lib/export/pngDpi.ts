// Pure TypeScript PNG pHYs chunk injector (sets physical DPI metadata without re-encoding).

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeUint32BE(buf: Uint8Array, offset: number, value: number): void {
  buf[offset] = (value >>> 24) & 0xff;
  buf[offset + 1] = (value >>> 16) & 0xff;
  buf[offset + 2] = (value >>> 8) & 0xff;
  buf[offset + 3] = value & 0xff;
}

function readUint32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) >>> 0) +
    (buf[offset + 1] << 16) +
    (buf[offset + 2] << 8) +
    buf[offset + 3]
  );
}

/**
 * Inserts a pHYs chunk immediately after IHDR specifying pixels per meter for the given DPI.
 * Replaces any existing pHYs chunk if present.
 */
export function injectPngDpi(pngBytes: Uint8Array, dpi: number): Uint8Array {
  if (pngBytes.length < 33) return pngBytes;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (pngBytes[i] !== PNG_SIGNATURE[i]) return pngBytes;
  }

  const ppm = Math.round(dpi / 0.0254); // 350 DPI -> 13780 px/m

  // Build pHYs chunk: 4-byte length (9) + 4-byte type ('pHYs') + 9-byte data + 4-byte CRC.
  const physChunk = new Uint8Array(21);
  writeUint32BE(physChunk, 0, 9);
  physChunk[4] = 0x70; // p
  physChunk[5] = 0x48; // H
  physChunk[6] = 0x59; // Y
  physChunk[7] = 0x73; // s
  writeUint32BE(physChunk, 8, ppm);
  writeUint32BE(physChunk, 12, ppm);
  physChunk[16] = 1; // unit = meter
  const chunkCrc = crc32(physChunk.subarray(4, 17));
  writeUint32BE(physChunk, 17, chunkCrc);

  // Locate end of IHDR chunk and strip any existing pHYs chunk.
  const segments: Uint8Array[] = [pngBytes.subarray(0, 8)];
  let offset = 8;
  let inserted = false;

  while (offset + 12 <= pngBytes.length) {
    const length = readUint32BE(pngBytes, offset);
    const total = 12 + length;
    if (offset + total > pngBytes.length) break;

    const type = String.fromCharCode(
      pngBytes[offset + 4],
      pngBytes[offset + 5],
      pngBytes[offset + 6],
      pngBytes[offset + 7],
    );

    if (type !== 'pHYs') {
      segments.push(pngBytes.subarray(offset, offset + total));
    }

    if (type === 'IHDR' && !inserted) {
      segments.push(physChunk);
      inserted = true;
    }

    offset += total;
    if (type === 'IEND') break;
  }

  if (offset < pngBytes.length) {
    segments.push(pngBytes.subarray(offset));
  }

  const totalLength = segments.reduce((acc, s) => acc + s.byteLength, 0);
  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const s of segments) {
    output.set(s, cursor);
    cursor += s.byteLength;
  }
  return output;
}
