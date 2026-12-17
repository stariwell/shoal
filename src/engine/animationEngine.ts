/**
 * 2D Animation Assist Engine, Onion-Skinning Math, Sprite Sheet Layout
 * & Self-Contained Pure TypeScript GIF89a LZW Binary Encoder (zero external deps!)
 */
import type { AnimationLoopMode, AnimationState, Layer } from '../types/editor';

export interface OnionSkinGhost {
  frameIndex: number;
  layerId: string;
  opacity: number; // 0..1
  tintHex: string; // rose for trailing, cyan for leading
  direction: 'prev' | 'next';
}

export interface SpriteSheetLayout {
  columns: number;
  rows: number;
  sheetWidth: number;
  sheetHeight: number;
  placements: Array<{ frameIndex: number; x: number; y: number }>;
}

/**
 * Extracts ordered top-level animatable frame layers (excluding pinned background & pinned foreground).
 */
export function getAnimationFrameLayers(layers: Layer[], anim: AnimationState): Layer[] {
  const topLevel = layers.filter(
    (l) =>
      !l.parentId &&
      l.type !== 'adjustment' &&
      l.id !== anim.pinnedBgLayerId &&
      l.id !== anim.pinnedFgLayerId,
  );
  // Bottom-to-top intuitive flipbook order: bottom layer = Frame 1, top layer = Frame N
  return [...topLevel].reverse();
}

/**
 * Computes next frame index respecting Loop, Ping-Pong, and One-Shot playback modes.
 */
export function stepAnimationFrame(
  currentIndex: number,
  frameCount: number,
  mode: AnimationLoopMode,
  direction: 1 | -1,
): { nextIndex: number; nextDirection: 1 | -1; shouldStop: boolean } {
  if (frameCount <= 1) return { nextIndex: 0, nextDirection: 1, shouldStop: mode === 'once' };

  if (mode === 'loop') {
    return { nextIndex: (currentIndex + 1) % frameCount, nextDirection: 1, shouldStop: false };
  }
  if (mode === 'once') {
    if (currentIndex + 1 >= frameCount) {
      return { nextIndex: frameCount - 1, nextDirection: 1, shouldStop: true };
    }
    return { nextIndex: currentIndex + 1, nextDirection: 1, shouldStop: false };
  }
  // Ping-Pong
  const candidate = currentIndex + direction;
  if (candidate >= frameCount) {
    return { nextIndex: Math.max(0, frameCount - 2), nextDirection: -1, shouldStop: false };
  }
  if (candidate < 0) {
    return { nextIndex: Math.min(frameCount - 1, 1), nextDirection: 1, shouldStop: false };
  }
  return { nextIndex: candidate, nextDirection: direction, shouldStop: false };
}

/**
 * Computes previous (rose) and next (cyan) onion-skinning ghost layers with smooth opacity falloff.
 */
export function computeOnionSkinGhosts(
  frameLayers: Layer[],
  anim: AnimationState,
): OnionSkinGhost[] {
  if (!anim.enabled || !anim.onionSkinEnabled || anim.playing || frameLayers.length <= 1) {
    return [];
  }
  const activeIdx = Math.max(0, Math.min(frameLayers.length - 1, anim.activeFrameIndex));
  const baseAlpha = Math.max(0.05, Math.min(0.85, anim.onionOpacity / 100));
  const ghosts: OnionSkinGhost[] = [];

  for (let d = 1; d <= anim.onionPrevCount; d++) {
    const idx = activeIdx - d;
    if (idx < 0) break;
    const falloff = 1 - (d - 1) / Math.max(1, anim.onionPrevCount + 0.4);
    ghosts.push({
      frameIndex: idx,
      layerId: frameLayers[idx].id,
      opacity: Number((baseAlpha * falloff).toFixed(3)),
      tintHex: '#f43f5e', // Rose trailing ghost
      direction: 'prev',
    });
  }

  for (let d = 1; d <= anim.onionNextCount; d++) {
    const idx = activeIdx + d;
    if (idx >= frameLayers.length) break;
    const falloff = 1 - (d - 1) / Math.max(1, anim.onionNextCount + 0.4);
    ghosts.push({
      frameIndex: idx,
      layerId: frameLayers[idx].id,
      opacity: Number((baseAlpha * falloff).toFixed(3)),
      tintHex: '#06b6d4', // Cyan leading ghost
      direction: 'next',
    });
  }

  return ghosts;
}

/**
 * Computes a clean compact PNG Sprite Sheet grid layout for N animation frames.
 */
export function computeSpriteSheetLayout(
  frameCount: number,
  frameWidth: number,
  frameHeight: number,
  maxCols = 8,
): SpriteSheetLayout {
  const count = Math.max(1, frameCount);
  const columns = Math.max(1, Math.min(maxCols, Math.ceil(Math.sqrt(count))));
  const rows = Math.ceil(count / columns);
  const placements: Array<{ frameIndex: number; x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    placements.push({ frameIndex: i, x: col * frameWidth, y: row * frameHeight });
  }
  return {
    columns,
    rows,
    sheetWidth: columns * frameWidth,
    sheetHeight: rows * frameHeight,
    placements,
  };
}

/* ============================================================================
 * PURE TYPESCRIPT GIF89a LZW BINARY ENCODER (OFFLINE, ZERO EXTERNAL DEPS)
 * Uses crisp 6-6-6 RGB + grayscale 256-color Global Color Table with optional
 * Floyd-Steinberg error diffusion dithering and standard variable-width LZW.
 * ============================================================================ */

export interface GifFrameInput {
  rgba: Uint8ClampedArray;
  delayCs: number; // Delay in centiseconds (1/100s), e.g., 8 = 12.5fps
}

/**
 * Builds a balanced 256-color GIF palette:
 * - Indices 0..215: 6x6x6 RGB color cube
 * - Indices 216..254: 39 smooth grayscale ramp levels
 * - Index 255: Pure white / fallback
 */
function buildStandard256Palette(): Uint8Array {
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx++] = Math.round((r * 255) / 5);
        pal[idx++] = Math.round((g * 255) / 5);
        pal[idx++] = Math.round((b * 255) / 5);
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i * 255) / 39);
    pal[idx++] = v;
    pal[idx++] = v;
    pal[idx++] = v;
  }
  return pal;
}

function quantizeFrameToIndices(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  dither = true,
): Uint8Array {
  const out = new Uint8Array(width * height);
  const buf = new Float32Array(width * height * 3);
  for (let i = 0, p = 0; i < width * height; i++, p += 4) {
    // Composite transparent pixels over white for crisp GIF output
    const a = rgba[p + 3] / 255;
    buf[i * 3] = rgba[p] * a + 255 * (1 - a);
    buf[i * 3 + 1] = rgba[p + 1] * a + 255 * (1 - a);
    buf[i * 3 + 2] = rgba[p + 2] * a + 255 * (1 - a);
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const r = Math.max(0, Math.min(255, buf[idx * 3]));
      const g = Math.max(0, Math.min(255, buf[idx * 3 + 1]));
      const b = Math.max(0, Math.min(255, buf[idx * 3 + 2]));

      const ri = Math.round((r * 5) / 255);
      const gi = Math.round((g * 5) / 255);
      const bi = Math.round((b * 5) / 255);
      const qr = (ri * 255) / 5;
      const qg = (gi * 255) / 5;
      const qb = (bi * 255) / 5;

      // Also check grayscale ramp for neutral tones
      const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      const grayIdx = Math.round((gray * 39) / 255);
      const grayVal = (grayIdx * 255) / 39;

      const cubeErr = (r - qr) ** 2 + (g - qg) ** 2 + (b - qb) ** 2;
      const grayErr = (r - grayVal) ** 2 + (g - grayVal) ** 2 + (b - grayVal) ** 2;

      let chosenR: number;
      let chosenG: number;
      let chosenB: number;
      if (grayErr < cubeErr) {
        out[idx] = 216 + grayIdx;
        chosenR = chosenG = chosenB = grayVal;
      } else {
        out[idx] = ri * 36 + gi * 6 + bi;
        chosenR = qr;
        chosenG = qg;
        chosenB = qb;
      }

      if (dither) {
        const er = r - chosenR;
        const eg = g - chosenG;
        const eb = b - chosenB;
        const spread = (nx: number, ny: number, weight: number) => {
          if (nx < 0 || nx >= width || ny >= height) return;
          const ni = (ny * width + nx) * 3;
          buf[ni] += er * weight;
          buf[ni + 1] += eg * weight;
          buf[ni + 2] += eb * weight;
        };
        spread(x + 1, y, 7 / 16);
        spread(x - 1, y + 1, 3 / 16);
        spread(x, y + 1, 5 / 16);
        spread(x + 1, y + 1, 1 / 16);
      }
    }
  }
  return out;
}

/**
 * Standard GIF89a variable-bit-width LZW encoder emitting packed sub-blocks.
 */
function lzwEncode(indices: Uint8Array, minCodeSize = 8): number[] {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;

  const bytes: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;
  let subBlock: number[] = [];

  const flushSubBlock = () => {
    if (subBlock.length > 0) {
      bytes.push(subBlock.length, ...subBlock);
      subBlock = [];
    }
  };

  const emitCode = (code: number, size: number) => {
    bitBuffer |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      subBlock.push(bitBuffer & 0xff);
      if (subBlock.length === 255) flushSubBlock();
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const dict = new Map<number, number>();

  const resetDict = () => {
    dict.clear();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  bytes.push(minCodeSize);
  emitCode(clearCode, codeSize);

  if (indices.length > 0) {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const found = dict.get(key);
      if (found !== undefined) {
        prefix = found;
      } else {
        emitCode(prefix, codeSize);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize++;
          }
        } else {
          emitCode(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }
    emitCode(prefix, codeSize);
  }

  emitCode(eoiCode, codeSize);
  if (bitCount > 0) {
    subBlock.push(bitBuffer & 0xff);
  }
  flushSubBlock();
  bytes.push(0x00); // Block terminator
  return bytes;
}

/**
 * Encodes an array of RGBA animation frames into a spec-compliant animated GIF89a binary buffer.
 */
export function encodeAnimatedGif89a(
  width: number,
  height: number,
  frames: GifFrameInput[],
  loopCount = 0, // 0 = infinite loop
  dither = true,
): Uint8Array {
  const w = Math.max(1, Math.min(65535, Math.round(width)));
  const h = Math.max(1, Math.min(65535, Math.round(height)));
  const palette = buildStandard256Palette();
  const out: number[] = [];

  // Header: GIF89a
  out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
  // Logical Screen Descriptor
  out.push(w & 0xff, (w >> 8) & 0xff);
  out.push(h & 0xff, (h >> 8) & 0xff);
  // Global Color Table Flag (1) | Color Res (7) | Sort (0) | GCT Size (7 => 256 colors)
  out.push(0xf7);
  out.push(0x00); // Background color index
  out.push(0x00); // Pixel aspect ratio

  // Global Color Table (768 bytes)
  for (let i = 0; i < palette.length; i++) out.push(palette[i]);

  // NETSCAPE2.0 Application Extension for looping
  out.push(
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, loopCount & 0xff, (loopCount >> 8) & 0xff, 0x00,
  );

  for (const frame of frames) {
    const delay = Math.max(2, Math.min(65535, Math.round(frame.delayCs || 8)));
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04, 0x04, delay & 0xff, (delay >> 8) & 0xff, 0x00, 0x00);
    // Image Descriptor
    out.push(0x2c, 0x00, 0x00, 0x00, 0x00, w & 0xff, (w >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff, 0x00);
    // Quantize & LZW compress
    const indices = quantizeFrameToIndices(frame.rgba, w, h, dither);
    const lzw = lzwEncode(indices, 8);
    for (let i = 0; i < lzw.length; i++) out.push(lzw[i]);
  }

  // GIF Trailer
  out.push(0x3b);
  return new Uint8Array(out);
}
