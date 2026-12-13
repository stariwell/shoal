/**
 * Native Adobe Photoshop `.ABR` Binary Brush Importer (v6 – v10)
 *
 * Parses Adobe `8BIM` + `samp` sampled brush tip sections directly in the browser,
 * supporting both raw uncompressed (compression=0) and Apple PackBits RLE (compression=1)
 * 8-bit & 16-bit grayscale alpha masks. Zero external dependencies.
 */

export interface AbrParsedBrush {
  name: string;
  width: number;
  height: number;
  /** Straight RGBA pixels (white RGB, brush opacity in alpha channel) ready for tip stamps */
  rgba: Uint8ClampedArray;
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < bytes.length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

/**
 * Decodes a single scanline of Apple PackBits RLE into `dst[dstOffset .. dstOffset + expectedBytes]`.
 */
export function decodePackBitsRow(
  src: Uint8Array,
  srcOffset: number,
  srcLen: number,
  dst: Uint8Array,
  dstOffset: number,
  expectedBytes: number,
): void {
  let inPos = srcOffset;
  const inEnd = Math.min(src.length, srcOffset + srcLen);
  let outPos = dstOffset;
  const outEnd = Math.min(dst.length, dstOffset + expectedBytes);

  while (inPos < inEnd && outPos < outEnd) {
    let header = src[inPos++];
    if (header > 127) header -= 256; // int8

    if (header >= 0) {
      const count = header + 1;
      for (let i = 0; i < count && inPos < inEnd && outPos < outEnd; i++) {
        dst[outPos++] = src[inPos++];
      }
    } else if (header !== -128) {
      const count = 1 - header;
      if (inPos >= inEnd) break;
      const val = src[inPos++];
      for (let i = 0; i < count && outPos < outEnd; i++) {
        dst[outPos++] = val;
      }
    }
  }
}

/**
 * Parses an Adobe Photoshop `.abr` binary ArrayBuffer (versions 6–10) into usable RGBA brush tip stamps.
 */
export function parseAbrBuffer(buffer: ArrayBufferLike): AbrParsedBrush[] {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < 16) return [];

  const dv = new DataView(buffer);
  const version = dv.getUint16(0, false);
  const subVersion = dv.getUint16(2, false);

  // Support v6..v10 (modern Photoshop 8BIM-chunked ABR format)
  if (version < 6 || version > 10) {
    return [];
  }

  const results: AbrParsedBrush[] = [];
  let offset = 4;

  while (offset + 12 <= bytes.byteLength) {
    const sig = readAscii(bytes, offset, 4);
    if (sig !== '8BIM') break;
    const tag = readAscii(bytes, offset + 4, 4);
    const sectionSize = dv.getUint32(offset + 8, false);
    const sectionStart = offset + 12;
    const sectionEnd = Math.min(bytes.byteLength, sectionStart + sectionSize);

    if (tag === 'samp') {
      let pos = sectionStart;
      let index = 1;

      while (pos + 4 <= sectionEnd) {
        const brushLen = dv.getUint32(pos, false);
        pos += 4;
        if (brushLen === 0 || pos + brushLen > sectionEnd) break;

        const brushEnd = pos + brushLen;
        const parsed = parseSampBrushEntry(bytes, dv, pos, brushEnd, subVersion, index);
        if (parsed) {
          results.push(parsed);
          index++;
        }

        // Pad to 4-byte boundary within samp section
        const paddedLen = (brushLen + 3) & ~3;
        pos = pos + paddedLen;
        if (results.length >= 64) break;
      }
    }

    offset = sectionStart + ((sectionSize + 3) & ~3);
  }

  return results;
}

function parseSampBrushEntry(
  bytes: Uint8Array,
  dv: DataView,
  start: number,
  end: number,
  subVersion: number,
  index: number,
): AbrParsedBrush | null {
  let pos = start;
  if (pos >= end) return null;

  // Pascal string brush UUID/ID
  const idLen = bytes[pos++];
  pos += idLen;

  // Sub-version header skip:
  // v6.1 skips 10 bytes (misc + bounds); v6.2+ skips 264 bytes before bounds [top, left, bottom, right]
  const skipBytes = subVersion === 1 ? 10 : 264;
  if (pos + skipBytes + 19 > end) return null;
  pos += skipBytes;

  const top = dv.getInt32(pos, false);
  const left = dv.getInt32(pos + 4, false);
  const bottom = dv.getInt32(pos + 8, false);
  const right = dv.getInt32(pos + 12, false);
  pos += 16;

  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0 || width > 2048 || height > 2048) return null;

  const depth = dv.getUint16(pos, false);
  const compression = bytes[pos + 2];
  pos += 3;

  if (depth !== 8 && depth !== 16) return null;
  const bytesPerPixel = depth === 16 ? 2 : 1;
  const rowBytes = width * bytesPerPixel;
  const rawGray = new Uint8Array(height * rowBytes);

  if (compression === 0) {
    const available = Math.min(rawGray.length, end - pos);
    rawGray.set(bytes.subarray(pos, pos + available));
  } else if (compression === 1) {
    // PackBits RLE: row byte-length table (height * uint16) followed by encoded scanlines
    if (pos + height * 2 > end) return null;
    const rowLengths = new Uint16Array(height);
    for (let y = 0; y < height; y++) {
      rowLengths[y] = dv.getUint16(pos + y * 2, false);
    }
    pos += height * 2;
    for (let y = 0; y < height && pos < end; y++) {
      const rLen = rowLengths[y];
      decodePackBitsRow(bytes, pos, rLen, rawGray, y * rowBytes, rowBytes);
      pos += rLen;
    }
  } else {
    return null;
  }

  // Convert grayscale intensity into straight white RGBA alpha mask
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const alpha = depth === 16 ? rawGray[i * 2] : rawGray[i];
    const o = i * 4;
    rgba[o] = 255;
    rgba[o + 1] = 255;
    rgba[o + 2] = 255;
    rgba[o + 3] = alpha;
  }

  return {
    name: `ABR Tip #${index} (${width}×${height})`,
    width,
    height,
    rgba,
  };
}

/**
 * Helper used for testing & exporting synthetic ABR v6.1 buffers with raw or RLE-compressed grayscale tips.
 */
export function buildSampleAbrBuffer(
  alphaMask: Uint8Array,
  width: number,
  height: number,
  useRle = false,
): ArrayBuffer {
  const idStr = 'shoal-tip';
  const idBytes = new TextEncoder().encode(idStr);

  // Encode pixel payload
  let pixelPayload: Uint8Array;
  if (!useRle) {
    pixelPayload = alphaMask.slice(0, width * height);
  } else {
    const encodedRows: Uint8Array[] = [];
    for (let y = 0; y < height; y++) {
      const row = alphaMask.subarray(y * width, (y + 1) * width);
      const chunks: number[] = [];
      let x = 0;
      while (x < width) {
        let run = 1;
        while (x + run < width && run < 128 && row[x + run] === row[x]) run++;
        if (run >= 3) {
          chunks.push((1 - run) & 0xff, row[x]);
          x += run;
        } else {
          const litStart = x;
          let litLen = 0;
          while (x + litLen < width && litLen < 128) {
            if (
              x + litLen + 2 < width &&
              row[x + litLen] === row[x + litLen + 1] &&
              row[x + litLen] === row[x + litLen + 2]
            ) {
              break;
            }
            litLen++;
          }
          chunks.push(litLen - 1);
          for (let k = 0; k < litLen; k++) chunks.push(row[litStart + k]);
          x += litLen;
        }
      }
      encodedRows.push(new Uint8Array(chunks));
    }
    const totalRle = encodedRows.reduce((acc, r) => acc + r.length, 0);
    pixelPayload = new Uint8Array(height * 2 + totalRle);
    const pdv = new DataView(pixelPayload.buffer);
    let pOff = height * 2;
    for (let y = 0; y < height; y++) {
      pdv.setUint16(y * 2, encodedRows[y].length, false);
      pixelPayload.set(encodedRows[y], pOff);
      pOff += encodedRows[y].length;
    }
  }

  // Entry body: 1 + idBytes.length + 10 (v6.1 skip) + 16 (bounds) + 3 (depth+comp) + pixelPayload.length
  const entryLen = 1 + idBytes.length + 10 + 16 + 3 + pixelPayload.length;
  const paddedEntryLen = (entryLen + 3) & ~3;
  const sampSectionSize = 4 + paddedEntryLen;
  const totalBytes = 4 + 12 + sampSectionSize;

  const out = new ArrayBuffer(totalBytes);
  const bytes = new Uint8Array(out);
  const dv = new DataView(out);

  // Header: version 6, subVersion 1
  dv.setUint16(0, 6, false);
  dv.setUint16(2, 1, false);

  // 8BIM samp section
  bytes.set([0x38, 0x42, 0x49, 0x4d, 0x73, 0x61, 0x6d, 0x70], 4);
  dv.setUint32(12, sampSectionSize, false);

  // Entry length + Pascal ID
  let pos = 16;
  dv.setUint32(pos, entryLen, false);
  pos += 4;
  bytes[pos++] = idBytes.length;
  bytes.set(idBytes, pos);
  pos += idBytes.length;
  pos += 10; // v6.1 misc bytes

  // Bounds: top=0, left=0, bottom=height, right=width
  dv.setInt32(pos, 0, false);
  dv.setInt32(pos + 4, 0, false);
  dv.setInt32(pos + 8, height, false);
  dv.setInt32(pos + 12, width, false);
  pos += 16;

  // Depth = 8, Compression = 0 or 1
  dv.setUint16(pos, 8, false);
  bytes[pos + 2] = useRle ? 1 : 0;
  pos += 3;

  bytes.set(pixelPayload, pos);
  return out;
}

/**
 * Converts an AbrParsedBrush into a browser PNG data URL suitable for Shoal's `customTipDataUrl`.
 */
export function abrBrushToDataUrl(brush: AbrParsedBrush): string {
  const maxDim = 256;
  const scale = Math.min(1, maxDim / Math.max(brush.width, brush.height));
  const outW = Math.max(1, Math.round(brush.width * scale));
  const outH = Math.max(1, Math.round(brush.height * scale));

  const src = document.createElement('canvas');
  src.width = brush.width;
  src.height = brush.height;
  const sCtx = src.getContext('2d');
  if (!sCtx) return '';
  const imgData = new ImageData(new Uint8ClampedArray(brush.rgba), brush.width, brush.height);
  sCtx.putImageData(imgData, 0, 0);

  if (outW === brush.width && outH === brush.height) {
    return src.toDataURL('image/png');
  }
  const dst = document.createElement('canvas');
  dst.width = outW;
  dst.height = outH;
  const dCtx = dst.getContext('2d');
  if (!dCtx) return src.toDataURL('image/png');
  dCtx.drawImage(src, 0, 0, outW, outH);
  return dst.toDataURL('image/png');
}
