/**
 * Pure TypeScript Animation File Formats Engine (Zero-DOM):
 * - Lossless 24-bit RGBA APNG Encoder (acTL / fcTL / fdAT chunks + CRC32 + zlib stored blocks)
 * - Multi-frame GIF89a Decoder (LZW decompression + disposal methods -> animation frames)
 * - Sprite Sheet + JSON Atlas Generator (TexturePacker / Phaser / Godot / Unity compatible)
 * - Sprite Sheet Slicer (grid columns x rows -> individual frame buffers)
 * - Standard ZIP Archive Writer (PNG Frame Sequence + Atlas export in 1 download)
 */

// ---------------------------------------------------------------------------
// CRC32 & Adler32 Helpers
// ---------------------------------------------------------------------------

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

/**
 * Wraps raw bytes in a valid zlib stream using uncompressed DEFLATE stored blocks (RFC 1950/1951).
 * 100% deterministic, zero external dependencies, universally decodable by all browsers & engines.
 */
function zlibStore(raw: Uint8Array): Uint8Array {
  const MAX_BLOCK = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_BLOCK));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  let p = 0;
  out[p++] = 0x78; // CMF: deflate, 32K window
  out[p++] = 0x01; // FLG: no preset dict, check bits

  let offset = 0;
  for (let b = 0; b < blockCount; b++) {
    const remaining = raw.length - offset;
    const len = Math.min(MAX_BLOCK, remaining);
    const isFinal = b === blockCount - 1 ? 1 : 0;
    const nlen = (~len) & 0xffff;
    out[p++] = isFinal; // BFINAL | BTYPE=00 (stored)
    out[p++] = len & 0xff;
    out[p++] = (len >>> 8) & 0xff;
    out[p++] = nlen & 0xff;
    out[p++] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(offset, offset + len), p);
    p += len;
    offset += len;
  }

  const checksum = adler32(raw);
  out[p++] = (checksum >>> 24) & 0xff;
  out[p++] = (checksum >>> 16) & 0xff;
  out[p++] = (checksum >>> 8) & 0xff;
  out[p++] = checksum & 0xff;
  return out;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(4 + 4 + data.length + 4);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  const crcVal = crc32(chunk.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crcVal, false);
  return chunk;
}

function encodePngScanlines(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const rowBytes = width * 4;
  const raw = new Uint8Array(height * (1 + rowBytes));
  for (let y = 0; y < height; y++) {
    const dst = y * (1 + rowBytes);
    raw[dst] = 0; // Filter type 0 (None)
    raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), dst + 1);
  }
  return zlibStore(raw);
}

// ---------------------------------------------------------------------------
// 1. Lossless 24-bit RGBA APNG Encoder
// ---------------------------------------------------------------------------

export interface ApngFrameInput {
  rgba: Uint8ClampedArray;
  delayMs: number;
}

/**
 * Encodes a sequence of full-color 32-bit RGBA frames into a standards-compliant
 * Animated PNG (.apng / .png) file with acTL, fcTL, IDAT, and fdAT chunks.
 */
export function encodeAnimatedPng(
  width: number,
  height: number,
  frames: ApngFrameInput[],
  loopCount = 0,
): Uint8Array {
  if (width <= 0 || height <= 0 || frames.length === 0) return new Uint8Array(0);

  const chunks: Uint8Array[] = [];
  // PNG 8-byte signature
  chunks.push(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]));

  // IHDR
  const ihdr = new Uint8Array(13);
  const ihdrDv = new DataView(ihdr.buffer);
  ihdrDv.setUint32(0, width, false);
  ihdrDv.setUint32(4, height, false);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // RGBA truecolor + alpha
  ihdr[10] = 0; // Deflate
  ihdr[11] = 0; // Adaptive filtering
  ihdr[12] = 0; // No interlace
  chunks.push(makePngChunk('IHDR', ihdr));

  // acTL (Animation Control Chunk)
  const actl = new Uint8Array(8);
  const actlDv = new DataView(actl.buffer);
  actlDv.setUint32(0, frames.length, false);
  actlDv.setUint32(4, Math.max(0, loopCount), false);
  chunks.push(makePngChunk('acTL', actl));

  let seq = 0;

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const delayNum = Math.max(10, Math.min(65535, Math.round(f.delayMs)));
    const delayDen = 1000;

    // fcTL (Frame Control Chunk - 26 bytes)
    const fctl = new Uint8Array(26);
    const fctlDv = new DataView(fctl.buffer);
    fctlDv.setUint32(0, seq++, false);
    fctlDv.setUint32(4, width, false);
    fctlDv.setUint32(8, height, false);
    fctlDv.setUint32(12, 0, false); // x_offset
    fctlDv.setUint32(16, 0, false); // y_offset
    fctlDv.setUint16(20, delayNum, false);
    fctlDv.setUint16(22, delayDen, false);
    fctl[24] = 0; // dispose_op: APNG_DISPOSE_OP_NONE
    fctl[25] = 0; // blend_op: APNG_BLEND_OP_SOURCE (replace canvas cleanly)
    chunks.push(makePngChunk('fcTL', fctl));

    const zData = encodePngScanlines(f.rgba, width, height);
    if (i === 0) {
      chunks.push(makePngChunk('IDAT', zData));
    } else {
      const fdat = new Uint8Array(4 + zData.length);
      new DataView(fdat.buffer).setUint32(0, seq++, false);
      fdat.set(zData, 4);
      chunks.push(makePngChunk('fdAT', fdat));
    }
  }

  chunks.push(makePngChunk('IEND', new Uint8Array(0)));

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Pure-TS Multi-Frame GIF89a Decoder
// ---------------------------------------------------------------------------

export interface DecodedGifFrame {
  rgba: Uint8ClampedArray;
  delayCs: number;
}

export interface DecodedGifAnimation {
  width: number;
  height: number;
  frames: DecodedGifFrame[];
}

function lzwDecodeGif(minCodeSize: number, data: Uint8Array, expectedPixels: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const out = new Uint8Array(expectedPixels);
  let outPos = 0;

  const prefix = new Int32Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4096);

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let codeMask = (1 << codeSize) - 1;

  let bitBuf = 0;
  let bitCount = 0;
  let bytePos = 0;

  const readCode = (): number => {
    while (bitCount < codeSize) {
      if (bytePos >= data.length) return eoiCode;
      bitBuf |= data[bytePos++] << bitCount;
      bitCount += 8;
    }
    const code = bitBuf & codeMask;
    bitBuf >>>= codeSize;
    bitCount -= codeSize;
    return code;
  };

  let prevCode = -1;
  let firstChar = 0;

  while (outPos < expectedPixels) {
    const code = readCode();
    if (code === eoiCode) break;
    if (code === clearCode) {
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
      codeMask = (1 << codeSize) - 1;
      prevCode = -1;
      continue;
    }

    let inCode = code;
    let sp = 0;

    if (prevCode === -1) {
      if (code < clearCode) {
        out[outPos++] = code;
        firstChar = code;
        prevCode = code;
      }
      continue;
    }

    if (code >= nextCode) {
      stack[sp++] = firstChar;
      inCode = prevCode;
    }

    while (inCode >= clearCode) {
      if (sp >= 4095) break;
      stack[sp++] = suffix[inCode];
      inCode = prefix[inCode];
    }

    firstChar = inCode & 0xff;
    stack[sp++] = firstChar;

    while (sp > 0 && outPos < expectedPixels) {
      out[outPos++] = stack[--sp];
    }

    if (nextCode < 4096) {
      prefix[nextCode] = prevCode;
      suffix[nextCode] = firstChar;
      nextCode++;
      if (nextCode > codeMask && codeSize < 12) {
        codeSize++;
        codeMask = (1 << codeSize) - 1;
      }
    }
    prevCode = code;
  }

  return out;
}

/**
 * Decodes an animated GIF87a / GIF89a file into full RGBA frames so Shoal can
 * import animated GIFs straight onto the Animation Assist timeline.
 */
export function decodeAnimatedGif89a(bytes: Uint8Array): DecodedGifAnimation | null {
  if (bytes.length < 14) return null;
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5]);
  if (sig !== 'GIF89a' && sig !== 'GIF87a') return null;

  const width = bytes[6] | (bytes[7] << 8);
  const height = bytes[8] | (bytes[9] << 8);
  if (width <= 0 || height <= 0 || width > 8192 || height > 8192) return null;

  const packed = bytes[10];
  const hasGct = (packed & 0x80) !== 0;
  const gctSize = hasGct ? 1 << ((packed & 0x07) + 1) : 0;

  let pos = 13;
  let gct: Uint8Array | null = null;
  if (hasGct) {
    gct = bytes.subarray(pos, pos + gctSize * 3);
    pos += gctSize * 3;
  }

  const canvas = new Uint8ClampedArray(width * height * 4);
  const frames: DecodedGifFrame[] = [];

  let delayCs = 8;
  let transparentIdx = -1;
  let disposal = 0;

  const readSubBlocks = (): Uint8Array => {
    const parts: Uint8Array[] = [];
    let total = 0;
    while (pos < bytes.length) {
      const len = bytes[pos++];
      if (len === 0) break;
      const chunk = bytes.subarray(pos, Math.min(bytes.length, pos + len));
      parts.push(chunk);
      total += chunk.length;
      pos += chunk.length;
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      merged.set(part, offset);
      offset += part.length;
    }
    return merged;
  };

  while (pos < bytes.length) {
    const introducer = bytes[pos++];
    if (introducer === 0x3b) break; // Trailer

    if (introducer === 0x21) {
      // Extension block
      if (pos >= bytes.length) break;
      const label = bytes[pos++];
      if (label === 0xf9 && pos + 5 < bytes.length) {
        // Graphic Control Extension
        const blockSize = bytes[pos++];
        const gcePacked = bytes[pos];
        disposal = (gcePacked >> 2) & 0x07;
        const hasTrans = (gcePacked & 0x01) !== 0;
        delayCs = Math.max(2, bytes[pos + 1] | (bytes[pos + 2] << 8));
        transparentIdx = hasTrans ? bytes[pos + 3] : -1;
        pos += blockSize;
        if (pos < bytes.length && bytes[pos] === 0) pos++;
      } else {
        readSubBlocks();
      }
      continue;
    }

    if (introducer === 0x2c) {
      if (pos + 9 > bytes.length) break;
      const left = bytes[pos] | (bytes[pos + 1] << 8);
      const top = bytes[pos + 2] | (bytes[pos + 3] << 8);
      const iw = bytes[pos + 4] | (bytes[pos + 5] << 8);
      const ih = bytes[pos + 6] | (bytes[pos + 7] << 8);
      const imgPacked = bytes[pos + 8];
      pos += 9;

      const hasLct = (imgPacked & 0x80) !== 0;
      const interlaced = (imgPacked & 0x40) !== 0;
      const lctSize = hasLct ? 1 << ((imgPacked & 0x07) + 1) : 0;

      let palette = gct;
      if (hasLct) {
        palette = bytes.subarray(pos, pos + lctSize * 3);
        pos += lctSize * 3;
      }

      if (pos >= bytes.length) break;
      const minCodeSize = bytes[pos++];
      const compressed = readSubBlocks();
      const indices = lzwDecodeGif(minCodeSize, compressed, iw * ih);

      const prevBackup = disposal === 3 ? new Uint8ClampedArray(canvas) : null;

      if (palette) {
        const writeRow = (srcRow: number, dstRow: number) => {
          const dy = top + dstRow;
          if (dy < 0 || dy >= height) return;
          for (let x = 0; x < iw; x++) {
            const dx = left + x;
            if (dx < 0 || dx >= width) continue;
            const cIdx = indices[srcRow * iw + x];
            if (cIdx === transparentIdx) continue;
            const po = cIdx * 3;
            if (po + 2 >= palette!.length) continue;
            const co = (dy * width + dx) * 4;
            canvas[co] = palette![po];
            canvas[co + 1] = palette![po + 1];
            canvas[co + 2] = palette![po + 2];
            canvas[co + 3] = 255;
          }
        };

        if (!interlaced) {
          for (let y = 0; y < ih; y++) writeRow(y, y);
        } else {
          const starts = [0, 4, 2, 1];
          const steps = [8, 8, 4, 2];
          let srcY = 0;
          for (let p = 0; p < 4; p++) {
            for (let y = starts[p]; y < ih; y += steps[p]) {
              writeRow(srcY++, y);
            }
          }
        }
      }

      frames.push({
        rgba: new Uint8ClampedArray(canvas),
        delayCs,
      });

      // Apply disposal for next frame
      if (disposal === 2) {
        for (let y = top; y < Math.min(height, top + ih); y++) {
          for (let x = left; x < Math.min(width, left + iw); x++) {
            const co = (y * width + x) * 4;
            canvas[co] = 0;
            canvas[co + 1] = 0;
            canvas[co + 2] = 0;
            canvas[co + 3] = 0;
          }
        }
      } else if (disposal === 3 && prevBackup) {
        canvas.set(prevBackup);
      }

      // Reset GCE state
      delayCs = 8;
      transparentIdx = -1;
      disposal = 0;
    }
  }

  if (frames.length === 0) return null;
  return { width, height, frames };
}

// ---------------------------------------------------------------------------
// 3. Sprite Sheet Atlas JSON + Sprite Sheet Slicer
// ---------------------------------------------------------------------------

export function buildSpriteSheetAtlasJson(
  docName: string,
  imageFileName: string,
  frameWidth: number,
  frameHeight: number,
  columns: number,
  rows: number,
  frameCount: number,
  fps: number,
): string {
  const framesObj: Record<string, unknown> = {};
  const frameList: string[] = [];
  for (let i = 0; i < frameCount; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const key = `${docName}_${String(i + 1).padStart(3, '0')}.png`;
    frameList.push(key);
    framesObj[key] = {
      frame: { x: col * frameWidth, y: row * frameHeight, w: frameWidth, h: frameHeight },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: frameWidth, h: frameHeight },
      sourceSize: { w: frameWidth, h: frameHeight },
      duration: Math.round(1000 / Math.max(1, fps)),
    };
  }

  return JSON.stringify(
    {
      frames: framesObj,
      animations: {
        default: frameList,
      },
      meta: {
        app: 'Shoal Studio',
        version: '2.0',
        image: imageFileName,
        format: 'RGBA8888',
        size: { w: columns * frameWidth, h: rows * frameHeight },
        fps,
        columns,
        rows,
        frameCount,
        scale: '1',
      },
    },
    null,
    2,
  );
}

/**
 * Slices a sprite sheet RGBA buffer into individual grid cells (left-to-right, top-to-bottom).
 */
export function sliceSpriteSheetRgba(
  rgba: Uint8ClampedArray,
  sheetWidth: number,
  sheetHeight: number,
  columns: number,
  rows: number,
  maxFrames?: number,
): { frameWidth: number; frameHeight: number; frames: Uint8ClampedArray[] } {
  const c = Math.max(1, Math.floor(columns));
  const r = Math.max(1, Math.floor(rows));
  const frameWidth = Math.max(1, Math.floor(sheetWidth / c));
  const frameHeight = Math.max(1, Math.floor(sheetHeight / r));
  const limit = maxFrames ? Math.min(c * r, Math.max(1, maxFrames)) : c * r;
  const frames: Uint8ClampedArray[] = [];

  for (let idx = 0; idx < limit; idx++) {
    const col = idx % c;
    const row = Math.floor(idx / c);
    const ox = col * frameWidth;
    const oy = row * frameHeight;
    const buf = new Uint8ClampedArray(frameWidth * frameHeight * 4);
    for (let y = 0; y < frameHeight; y++) {
      const srcStart = ((oy + y) * sheetWidth + ox) * 4;
      buf.set(rgba.subarray(srcStart, srcStart + frameWidth * 4), y * frameWidth * 4);
    }
    frames.push(buf);
  }
  return { frameWidth, frameHeight, frames };
}

// ---------------------------------------------------------------------------
// 4. Pure-TS Standard ZIP Archive Writer (Store Method 0 — Universal)
// ---------------------------------------------------------------------------

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

export function buildZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    // Local File Header (30 + nameLen)
    const lh = new Uint8Array(30 + nameBytes.length);
    const ldv = new DataView(lh.buffer);
    ldv.setUint32(0, 0x04034b50, true);
    ldv.setUint16(4, 20, true); // version needed
    ldv.setUint16(6, 0, true); // flags
    ldv.setUint16(8, 0, true); // method: stored
    ldv.setUint16(10, 0, true); // mod time
    ldv.setUint16(12, 0, true); // mod date
    ldv.setUint32(14, crc, true);
    ldv.setUint32(18, data.length, true);
    ldv.setUint32(22, data.length, true);
    ldv.setUint16(26, nameBytes.length, true);
    ldv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    // Central Directory Header (46 + nameLen)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(ch.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(8, 0, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint16(12, 0, true);
    cdv.setUint16(14, 0, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, data.length, true);
    cdv.setUint32(24, data.length, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint16(30, 0, true);
    cdv.setUint16(32, 0, true);
    cdv.setUint16(34, 0, true);
    cdv.setUint16(36, 0, true);
    cdv.setUint32(38, 0, true);
    cdv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + data.length;
  }

  const centralSize = centralParts.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(4, 0, true);
  edv.setUint16(6, 0, true);
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, offset, true);
  edv.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let p = 0;
  for (const part of localParts) {
    out.set(part, p);
    p += part.length;
  }
  for (const part of centralParts) {
    out.set(part, p);
    p += part.length;
  }
  out.set(eocd, p);
  return out;
}
