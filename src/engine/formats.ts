import type { ExportFormat, SerializedProject, VectorShape } from '../types/editor';

export interface ExportFormatMeta {
  id: ExportFormat;
  ext: string;
  label: string;
  category: 'Project' | 'Web' | 'Print & Pro' | 'Game & Icon' | 'Vector' | 'Animation & Rig';
  mime: string;
  description: string;
  supportsQuality: boolean;
}

export const EXPORT_FORMAT_META: ExportFormatMeta[] = [
  {
    id: 'shoal',
    ext: 'shoal',
    label: 'SHOAL',
    category: 'Project',
    mime: 'application/json',
    description: 'Native lossless archive — layers, vectors, masks, clipping & effects',
    supportsQuality: false,
  },
  {
    id: 'psd',
    ext: 'psd',
    label: 'PSD',
    category: 'Project',
    mime: 'image/vnd.adobe.photoshop',
    description: 'Adobe Photoshop layered document compatible with CC',
    supportsQuality: false,
  },
  {
    id: 'png',
    ext: 'png',
    label: 'PNG',
    category: 'Web',
    mime: 'image/png',
    description: 'Lossless raster with full alpha transparency',
    supportsQuality: false,
  },
  {
    id: 'jpeg',
    ext: 'jpg',
    label: 'JPEG',
    category: 'Web',
    mime: 'image/jpeg',
    description: 'Compact photo format with adjustable quality',
    supportsQuality: true,
  },
  {
    id: 'webp',
    ext: 'webp',
    label: 'WEBP',
    category: 'Web',
    mime: 'image/webp',
    description: 'Modern web raster with high compression & alpha',
    supportsQuality: true,
  },
  {
    id: 'avif',
    ext: 'avif',
    label: 'AVIF',
    category: 'Web',
    mime: 'image/avif',
    description: 'Next-gen ultra-compact HDR-ready web format',
    supportsQuality: true,
  },
  {
    id: 'tiff',
    ext: 'tiff',
    label: 'TIFF',
    category: 'Print & Pro',
    mime: 'image/tiff',
    description: 'Uncompressed 32-bit RGBA print & archival master',
    supportsQuality: false,
  },
  {
    id: 'pdf',
    ext: 'pdf',
    label: 'PDF',
    category: 'Print & Pro',
    mime: 'application/pdf',
    description: 'Print-ready PDF 1.4 document sized at document DPI',
    supportsQuality: true,
  },
  {
    id: 'bmp',
    ext: 'bmp',
    label: 'BMP',
    category: 'Game & Icon',
    mime: 'image/bmp',
    description: 'Uncompressed 32-bit BGRA Windows bitmap',
    supportsQuality: false,
  },
  {
    id: 'tga',
    ext: 'tga',
    label: 'TGA',
    category: 'Game & Icon',
    mime: 'image/x-tga',
    description: '32-bit Targa texture for Unreal, Unity & 3D pipelines',
    supportsQuality: false,
  },
  {
    id: 'ico',
    ext: 'ico',
    label: 'ICO',
    category: 'Game & Icon',
    mime: 'image/x-icon',
    description: 'App favicon & Windows desktop icon container',
    supportsQuality: false,
  },
  {
    id: 'svg',
    ext: 'svg',
    label: 'SVG',
    category: 'Vector',
    mime: 'image/svg+xml',
    description: 'Scalable vector graphics for logos, icons & web',
    supportsQuality: false,
  },
  {
    id: 'apng',
    ext: 'apng',
    label: 'APNG',
    category: 'Animation & Rig',
    mime: 'image/apng',
    description: 'Lossless 24-bit RGBA animated PNG with smooth alpha (zero GIF banding)',
    supportsQuality: false,
  },
  {
    id: 'gif',
    ext: 'gif',
    label: 'GIF',
    category: 'Animation & Rig',
    mime: 'image/gif',
    description: 'Universal GIF89a looping animation from Timeline frames',
    supportsQuality: false,
  },
  {
    id: 'webm',
    ext: 'webm',
    label: 'WEBM',
    category: 'Animation & Rig',
    mime: 'video/webm',
    description: 'Hardware-accelerated VP9/VP8 video capture at exact Timeline FPS',
    supportsQuality: false,
  },
  {
    id: 'spritesheet-atlas',
    ext: 'zip',
    label: 'SHEET+JSON',
    category: 'Animation & Rig',
    mime: 'application/zip',
    description: 'PNG Sprite Sheet + TexturePacker / Phaser / Godot JSON Atlas bundle',
    supportsQuality: false,
  },
  {
    id: 'png-sequence-zip',
    ext: 'zip',
    label: 'PNG SEQ ZIP',
    category: 'Animation & Rig',
    mime: 'application/zip',
    description: 'Numbered lossless PNG image sequence (frame_001.png...) in a ZIP archive',
    supportsQuality: false,
  },
  {
    id: 'rig-json',
    ext: 'rig.json',
    label: '2D RIG JSON',
    category: 'Animation & Rig',
    mime: 'application/json',
    description: 'Spine / Godot / Unity-friendly 2D skeletal rig, mesh weights & keyframes',
    supportsQuality: false,
  },
];

export const ACCEPTED_IMPORT_EXTENSIONS =
  '.psd,.shoal,.png,.apng,.jpg,.jpeg,.webp,.avif,.gif,.svg,.bmp,.tga,.tif,.tiff,.ico,.abr,.shoalbrush,.rig.json,.json,image/*';

export interface DecodedBitmap {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Encodes RGBA pixel buffer into a valid 32-bit uncompressed BGRA BMP file.
 */
export function encodeBmp(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const rowSize = width * 4;
  const pixelArraySize = rowSize * height;
  const headerSize = 14 + 40;
  const fileSize = headerSize + pixelArraySize;
  const out = new Uint8Array(fileSize);
  const dv = new DataView(out.buffer);

  // BITMAPFILEHEADER (14 bytes)
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  dv.setUint32(2, fileSize, true);
  dv.setUint32(6, 0, true);
  dv.setUint32(10, headerSize, true);

  // BITMAPINFOHEADER (40 bytes)
  dv.setUint32(14, 40, true);
  dv.setInt32(18, width, true);
  dv.setInt32(22, -height, true); // top-down bitmap
  dv.setUint16(26, 1, true); // planes
  dv.setUint16(28, 32, true); // 32-bit BGRA
  dv.setUint32(30, 0, true); // BI_RGB
  dv.setUint32(34, pixelArraySize, true);
  dv.setInt32(38, 2835, true); // ~72 DPI
  dv.setInt32(42, 2835, true);
  dv.setUint32(46, 0, true);
  dv.setUint32(50, 0, true);

  let dst = headerSize;
  for (let i = 0; i < width * height * 4; i += 4) {
    out[dst++] = rgba[i + 2]; // B
    out[dst++] = rgba[i + 1]; // G
    out[dst++] = rgba[i]; // R
    out[dst++] = rgba[i + 3]; // A
  }
  return out;
}

/**
 * Decodes 24-bit or 32-bit uncompressed BMP files.
 */
export function decodeBmp(buffer: ArrayBuffer): DecodedBitmap | null {
  if (buffer.byteLength < 54) return null;
  const bytes = new Uint8Array(buffer);
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d) return null;

  const dv = new DataView(buffer);
  const pixelOffset = dv.getUint32(10, true);
  const width = dv.getInt32(18, true);
  const rawHeight = dv.getInt32(22, true);
  const topDown = rawHeight < 0;
  const height = Math.abs(rawHeight);
  const bpp = dv.getUint16(28, true);
  const compression = dv.getUint32(30, true);

  if (width <= 0 || height <= 0 || (bpp !== 24 && bpp !== 32) || (compression !== 0 && compression !== 3)) {
    return null;
  }

  const out = new Uint8ClampedArray(width * height * 4);
  const bytesPerPixel = bpp / 8;
  const stride = Math.ceil((width * bytesPerPixel) / 4) * 4;

  for (let y = 0; y < height; y++) {
    const srcRow = topDown ? y : height - 1 - y;
    const rowStart = pixelOffset + srcRow * stride;
    if (rowStart + width * bytesPerPixel > bytes.length) break;
    for (let x = 0; x < width; x++) {
      const si = rowStart + x * bytesPerPixel;
      const di = (y * width + x) * 4;
      out[di] = bytes[si + 2]; // R
      out[di + 1] = bytes[si + 1]; // G
      out[di + 2] = bytes[si]; // B
      out[di + 3] = bytesPerPixel === 4 ? bytes[si + 3] : 255;
    }
  }
  return { width, height, data: out };
}

/**
 * Encodes RGBA pixel buffer into a valid 32-bit uncompressed BGRA Targa (TGA) file.
 */
export function encodeTga(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const headerSize = 18;
  const pixelBytes = width * height * 4;
  const out = new Uint8Array(headerSize + pixelBytes);
  const dv = new DataView(out.buffer);

  out[2] = 2; // uncompressed true-color image
  dv.setUint16(12, width, true);
  dv.setUint16(14, height, true);
  out[16] = 32; // 32 bpp
  out[17] = 0x28; // top-left origin (bit 5) + 8 alpha bits

  let dst = headerSize;
  for (let i = 0; i < pixelBytes; i += 4) {
    out[dst++] = rgba[i + 2]; // B
    out[dst++] = rgba[i + 1]; // G
    out[dst++] = rgba[i]; // R
    out[dst++] = rgba[i + 3]; // A
  }
  return out;
}

/**
 * Decodes 24-bit and 32-bit uncompressed (type 2) and RLE-compressed (type 10) TGA files.
 */
export function decodeTga(buffer: ArrayBuffer): DecodedBitmap | null {
  if (buffer.byteLength < 18) return null;
  const bytes = new Uint8Array(buffer);
  const dv = new DataView(buffer);

  const idLength = bytes[0];
  const colorMapType = bytes[1];
  const imageType = bytes[2];
  const width = dv.getUint16(12, true);
  const height = dv.getUint16(14, true);
  const bpp = bytes[16];
  const descriptor = bytes[17];

  if (colorMapType !== 0 || (imageType !== 2 && imageType !== 10) || (bpp !== 24 && bpp !== 32)) {
    return null;
  }
  if (width <= 0 || height <= 0) return null;

  const bytesPerPixel = bpp / 8;
  const topOrigin = (descriptor & 0x20) !== 0;
  const totalPixels = width * height;
  const rawRgba = new Uint8ClampedArray(totalPixels * 4);
  let src = 18 + idLength;

  if (imageType === 2) {
    for (let p = 0; p < totalPixels; p++) {
      if (src + bytesPerPixel > bytes.length) break;
      const di = p * 4;
      rawRgba[di] = bytes[src + 2];
      rawRgba[di + 1] = bytes[src + 1];
      rawRgba[di + 2] = bytes[src];
      rawRgba[di + 3] = bytesPerPixel === 4 ? bytes[src + 3] : 255;
      src += bytesPerPixel;
    }
  } else {
    // RLE compressed true-color
    let p = 0;
    while (p < totalPixels && src < bytes.length) {
      const header = bytes[src++];
      const count = (header & 0x7f) + 1;
      if ((header & 0x80) !== 0) {
        if (src + bytesPerPixel > bytes.length) break;
        const b = bytes[src];
        const g = bytes[src + 1];
        const r = bytes[src + 2];
        const a = bytesPerPixel === 4 ? bytes[src + 3] : 255;
        src += bytesPerPixel;
        for (let k = 0; k < count && p < totalPixels; k++, p++) {
          const di = p * 4;
          rawRgba[di] = r;
          rawRgba[di + 1] = g;
          rawRgba[di + 2] = b;
          rawRgba[di + 3] = a;
        }
      } else {
        for (let k = 0; k < count && p < totalPixels; k++, p++) {
          if (src + bytesPerPixel > bytes.length) break;
          const di = p * 4;
          rawRgba[di] = bytes[src + 2];
          rawRgba[di + 1] = bytes[src + 1];
          rawRgba[di + 2] = bytes[src];
          rawRgba[di + 3] = bytesPerPixel === 4 ? bytes[src + 3] : 255;
          src += bytesPerPixel;
        }
      }
    }
  }

  if (topOrigin) {
    return { width, height, data: rawRgba };
  }

  // Flip vertically when origin is bottom-left
  const flipped = new Uint8ClampedArray(totalPixels * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcOff = (height - 1 - y) * rowBytes;
    const dstOff = y * rowBytes;
    flipped.set(rawRgba.subarray(srcOff, srcOff + rowBytes), dstOff);
  }
  return { width, height, data: flipped };
}

/**
 * Encodes RGBA pixel buffer into a valid little-endian baseline uncompressed RGBA TIFF file.
 */
export function encodeTiff(rgba: Uint8ClampedArray, width: number, height: number, dpi = 300): Uint8Array {
  const numEntries = 12;
  const headerSize = 8;
  const ifdOffset = headerSize;
  const ifdSize = 2 + numEntries * 12 + 4;
  const bpsOffset = ifdOffset + ifdSize; // 8 bytes (4 x uint16)
  const xResOffset = bpsOffset + 8; // 8 bytes (rational)
  const yResOffset = xResOffset + 8; // 8 bytes (rational)
  const pixelOffset = yResOffset + 8;
  const pixelBytes = width * height * 4;

  const out = new Uint8Array(pixelOffset + pixelBytes);
  const dv = new DataView(out.buffer);

  // TIFF Header: little-endian 'II', magic 42, IFD offset
  out[0] = 0x49;
  out[1] = 0x49;
  dv.setUint16(2, 42, true);
  dv.setUint32(4, ifdOffset, true);

  let pos = ifdOffset;
  dv.setUint16(pos, numEntries, true);
  pos += 2;

  const writeTag = (tag: number, type: number, count: number, valueOrOffset: number) => {
    dv.setUint16(pos, tag, true);
    dv.setUint16(pos + 2, type, true);
    dv.setUint32(pos + 4, count, true);
    if (type === 3 && count === 1) {
      dv.setUint16(pos + 8, valueOrOffset, true);
      dv.setUint16(pos + 10, 0, true);
    } else {
      dv.setUint32(pos + 8, valueOrOffset, true);
    }
    pos += 12;
  };

  // Tags MUST be sorted in ascending tag ID order per TIFF 6.0 spec
  writeTag(256, 4, 1, width); // ImageWidth (LONG)
  writeTag(257, 4, 1, height); // ImageLength (LONG)
  writeTag(258, 3, 4, bpsOffset); // BitsPerSample (4 x SHORT -> offset)
  writeTag(259, 3, 1, 1); // Compression: 1 = None
  writeTag(262, 3, 1, 2); // PhotometricInterpretation: 2 = RGB
  writeTag(273, 4, 1, pixelOffset); // StripOffsets
  writeTag(277, 3, 1, 4); // SamplesPerPixel: 4 (RGBA)
  writeTag(278, 4, 1, height); // RowsPerStrip
  writeTag(279, 4, 1, pixelBytes); // StripByteCounts
  writeTag(282, 5, 1, xResOffset); // XResolution (RATIONAL)
  writeTag(283, 5, 1, yResOffset); // YResolution (RATIONAL)
  writeTag(338, 3, 1, 2); // ExtraSamples: 2 = Unassociated Alpha

  // Next IFD offset = 0
  dv.setUint32(pos, 0, true);

  // BitsPerSample values [8, 8, 8, 8]
  dv.setUint16(bpsOffset, 8, true);
  dv.setUint16(bpsOffset + 2, 8, true);
  dv.setUint16(bpsOffset + 4, 8, true);
  dv.setUint16(bpsOffset + 6, 8, true);

  // XResolution & YResolution rationals
  const cleanDpi = Math.max(1, Math.round(dpi));
  dv.setUint32(xResOffset, cleanDpi, true);
  dv.setUint32(xResOffset + 4, 1, true);
  dv.setUint32(yResOffset, cleanDpi, true);
  dv.setUint32(yResOffset + 4, 1, true);

  // Pixel data (RGBA interleaved)
  out.set(rgba.subarray(0, pixelBytes), pixelOffset);
  return out;
}

/**
 * Decodes baseline uncompressed 8-bit RGB or RGBA TIFF files (little or big endian).
 */
export function decodeTiff(buffer: ArrayBuffer): DecodedBitmap | null {
  if (buffer.byteLength < 16) return null;
  const bytes = new Uint8Array(buffer);
  const littleEndian = bytes[0] === 0x49 && bytes[1] === 0x49;
  const bigEndian = bytes[0] === 0x4d && bytes[1] === 0x4d;
  if (!littleEndian && !bigEndian) return null;

  const dv = new DataView(buffer);
  if (dv.getUint16(2, littleEndian) !== 42) return null;

  const ifdOffset = dv.getUint32(4, littleEndian);
  if (ifdOffset + 2 > buffer.byteLength) return null;
  const entryCount = dv.getUint16(ifdOffset, littleEndian);

  let width = 0;
  let height = 0;
  let compression = 1;
  let samplesPerPixel = 3;
  let stripOffsets: number[] = [];
  let stripByteCounts: number[] = [];

  const readUintArray = (type: number, count: number, valOffsetField: number): number[] => {
    const out: number[] = [];
    const elemSize = type === 3 ? 2 : type === 4 ? 4 : 1;
    const totalBytes = elemSize * count;
    const base = totalBytes <= 4 ? valOffsetField : dv.getUint32(valOffsetField, littleEndian);
    for (let i = 0; i < count; i++) {
      const p = base + i * elemSize;
      if (p + elemSize > buffer.byteLength) break;
      out.push(type === 3 ? dv.getUint16(p, littleEndian) : type === 4 ? dv.getUint32(p, littleEndian) : bytes[p]);
    }
    return out;
  };

  for (let i = 0; i < entryCount; i++) {
    const base = ifdOffset + 2 + i * 12;
    if (base + 12 > buffer.byteLength) break;
    const tag = dv.getUint16(base, littleEndian);
    const type = dv.getUint16(base + 2, littleEndian);
    const count = dv.getUint32(base + 4, littleEndian);
    const valOffsetField = base + 8;

    const firstVal = () => readUintArray(type, 1, valOffsetField)[0] ?? 0;

    if (tag === 256) width = firstVal();
    else if (tag === 257) height = firstVal();
    else if (tag === 259) compression = firstVal();
    else if (tag === 273) stripOffsets = readUintArray(type, count, valOffsetField);
    else if (tag === 277) samplesPerPixel = firstVal();
    else if (tag === 279) stripByteCounts = readUintArray(type, count, valOffsetField);
  }

  if (width <= 0 || height <= 0 || compression !== 1 || (samplesPerPixel !== 3 && samplesPerPixel !== 4) || stripOffsets.length === 0) {
    return null;
  }

  const out = new Uint8ClampedArray(width * height * 4);
  let pixelCursor = 0;
  const maxPixels = width * height;

  for (let s = 0; s < stripOffsets.length && pixelCursor < maxPixels; s++) {
    const start = stripOffsets[s];
    const len = stripByteCounts[s] ?? Math.min(bytes.length - start, (maxPixels - pixelCursor) * samplesPerPixel);
    const end = Math.min(bytes.length, start + len);
    for (let p = start; p + samplesPerPixel <= end && pixelCursor < maxPixels; p += samplesPerPixel) {
      const di = pixelCursor * 4;
      out[di] = bytes[p];
      out[di + 1] = bytes[p + 1];
      out[di + 2] = bytes[p + 2];
      out[di + 3] = samplesPerPixel === 4 ? bytes[p + 3] : 255;
      pixelCursor++;
    }
  }
  return { width, height, data: out };
}

/**
 * Wraps a PNG binary payload inside a valid Windows/Favicon ICO container.
 */
export function encodeIcoFromPng(pngBytes: Uint8Array, width: number, height: number): Uint8Array {
  const headerSize = 6 + 16;
  const out = new Uint8Array(headerSize + pngBytes.length);
  const dv = new DataView(out.buffer);

  // ICONDIR (6 bytes)
  dv.setUint16(0, 0, true); // reserved
  dv.setUint16(2, 1, true); // type = 1 (ICO)
  dv.setUint16(4, 1, true); // count = 1 image

  // ICONDIRENTRY (16 bytes)
  out[6] = width >= 256 ? 0 : width;
  out[7] = height >= 256 ? 0 : height;
  out[8] = 0; // color palette
  out[9] = 0; // reserved
  dv.setUint16(10, 1, true); // color planes
  dv.setUint16(12, 32, true); // bits per pixel
  dv.setUint32(14, pngBytes.length, true); // size of PNG image
  dv.setUint32(18, headerSize, true); // offset to PNG image

  out.set(pngBytes, headerSize);
  return out;
}

/**
 * Generates a self-contained, spec-compliant PDF 1.4 binary document embedding
 * a JPEG image XObject sized accurately to document DPI in PDF points (1/72 in).
 */
export function encodePdfFromJpeg(
  jpegBytes: Uint8Array,
  widthPx: number,
  heightPx: number,
  dpi = 300,
): Uint8Array {
  const safeDpi = Math.max(36, dpi);
  const pageW = Number(((widthPx * 72) / safeDpi).toFixed(2));
  const pageH = Number(((heightPx * 72) / safeDpi).toFixed(2));

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [0];

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Obj 1: Catalog
  offsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets.push(offset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Obj 3: Page
  offsets.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  // Obj 4: Image XObject
  offsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // Obj 5: Content stream placing image full-bleed
  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(offset);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  // Cross-reference table
  const xrefOffset = offset;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(total);
  let cursor = 0;
  for (const c of chunks) {
    result.set(c, cursor);
    cursor += c.length;
  }
  return result;
}

/**
 * Parses common SVG primitives (<rect>, <circle>, <ellipse>, <line>, <polygon>, <polyline>)
 * into native editable Shoal VectorShape objects.
 */
export function parseSvgToVectorShapes(svgText: string, fallbackW: number, fallbackH: number): VectorShape[] {
  const shapes: VectorShape[] = [];
  const attr = (tag: string, name: string): string | null => {
    const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i'));
    return m ? m[1].trim() : null;
  };
  const num = (tag: string, name: string, def = 0): number => {
    const raw = attr(tag, name);
    if (!raw) return def;
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : def;
  };

  let scaleX = 1;
  let scaleY = 1;
  let vbX = 0;
  let vbY = 0;
  const svgOpen = svgText.match(/<svg[^>]*>/i)?.[0] || '';
  const vb = attr(svgOpen, 'viewBox');
  if (vb) {
    const parts = vb.split(/[\s,]+/).map(Number).filter(Number.isFinite);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      vbX = parts[0];
      vbY = parts[1];
      const fit = Math.min(fallbackW / parts[2], fallbackH / parts[3]);
      scaleX = fit;
      scaleY = fit;
    }
  }

  const readColors = (tag: string) => {
    const fillAttr = attr(tag, 'fill');
    const strokeAttr = attr(tag, 'stroke');
    const sw = num(tag, 'stroke-width', strokeAttr && strokeAttr !== 'none' ? 2 : 0);
    const fillEnabled = fillAttr !== 'none';
    const fill = fillAttr && fillAttr !== 'none' ? fillAttr : '#38bdf8';
    const stroke = strokeAttr && strokeAttr !== 'none' ? strokeAttr : '#ffffff';
    return { fill, fillEnabled, stroke, strokeWidth: strokeAttr === 'none' ? 0 : sw };
  };

  let idx = 0;
  const tagRegex = /<(rect|circle|ellipse|line|polygon|polyline)\b[^>]*\/?>/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(svgText)) !== null) {
    const kind = m[1].toLowerCase();
    const tag = m[0];
    const colors = readColors(tag);
    idx++;

    if (kind === 'rect') {
      const x = (num(tag, 'x', 0) - vbX) * scaleX;
      const y = (num(tag, 'y', 0) - vbY) * scaleY;
      const width = num(tag, 'width', 80) * scaleX;
      const height = num(tag, 'height', 80) * scaleY;
      const rx = num(tag, 'rx', 0) * scaleX;
      shapes.push({
        id: `svg-rect-${idx}`,
        kind: 'rect',
        x,
        y,
        width,
        height,
        cornerRadius: rx,
        sides: 4,
        ...colors,
      });
    } else if (kind === 'circle') {
      const cx = (num(tag, 'cx', 0) - vbX) * scaleX;
      const cy = (num(tag, 'cy', 0) - vbY) * scaleY;
      const r = num(tag, 'r', 40) * scaleX;
      shapes.push({
        id: `svg-circle-${idx}`,
        kind: 'ellipse',
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
        cornerRadius: 0,
        sides: 0,
        ...colors,
      });
    } else if (kind === 'ellipse') {
      const cx = (num(tag, 'cx', 0) - vbX) * scaleX;
      const cy = (num(tag, 'cy', 0) - vbY) * scaleY;
      const rx = num(tag, 'rx', 50) * scaleX;
      const ry = num(tag, 'ry', 30) * scaleY;
      shapes.push({
        id: `svg-ellipse-${idx}`,
        kind: 'ellipse',
        x: cx - rx,
        y: cy - ry,
        width: rx * 2,
        height: ry * 2,
        cornerRadius: 0,
        sides: 0,
        ...colors,
      });
    } else if (kind === 'line') {
      const x1 = (num(tag, 'x1', 0) - vbX) * scaleX;
      const y1 = (num(tag, 'y1', 0) - vbY) * scaleY;
      const x2 = (num(tag, 'x2', 100) - vbX) * scaleX;
      const y2 = (num(tag, 'y2', 100) - vbY) * scaleY;
      shapes.push({
        id: `svg-line-${idx}`,
        kind: 'line',
        x: x1,
        y: y1,
        width: x2 - x1,
        height: y2 - y1,
        cornerRadius: 0,
        sides: 2,
        ...colors,
        fillEnabled: false,
        strokeWidth: Math.max(1, colors.strokeWidth || 2),
      });
    } else if (kind === 'polygon' || kind === 'polyline') {
      const ptsRaw = attr(tag, 'points') || '';
      const nums = ptsRaw.trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      const anchors = [];
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const px = (nums[i] - vbX) * scaleX;
        const py = (nums[i + 1] - vbY) * scaleY;
        anchors.push({ x: px, y: py });
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
      if (anchors.length >= 2) {
        shapes.push({
          id: `svg-poly-${idx}`,
          kind: 'path',
          x: minX,
          y: minY,
          width: Math.max(1, maxX - minX),
          height: Math.max(1, maxY - minY),
          cornerRadius: 0,
          sides: anchors.length,
          anchors,
          closed: kind === 'polygon',
          ...colors,
        });
      }
    }
  }
  return shapes;
}

/**
 * Serializes a project into a native `.shoal` lossless JSON archive string.
 */
export function serializeShoalArchive(project: SerializedProject): string {
  return JSON.stringify(
    {
      shoalFormatVersion: 2,
      application: 'Shoal Studio',
      exportedAt: new Date().toISOString(),
      project,
    },
    null,
    2,
  );
}

/**
 * Parses and validates a `.shoal` native lossless project archive.
 */
export function parseShoalArchive(text: string): SerializedProject | null {
  try {
    const parsed = JSON.parse(text);
    const candidate = parsed?.project && Array.isArray(parsed.project.layers) ? parsed.project : parsed;
    if (
      !candidate ||
      typeof candidate.width !== 'number' ||
      typeof candidate.height !== 'number' ||
      !Array.isArray(candidate.layers) ||
      candidate.layers.length === 0
    ) {
      return null;
    }
    return {
      id: typeof candidate.id === 'string' ? candidate.id : `shoal-${Date.now()}`,
      name: typeof candidate.name === 'string' ? candidate.name : 'Imported Shoal Project',
      width: Math.max(16, Math.min(8192, Math.round(candidate.width))),
      height: Math.max(16, Math.min(8192, Math.round(candidate.height))),
      dpi: typeof candidate.dpi === 'number' ? candidate.dpi : 300,
      colorMode: candidate.colorMode || 'RGB',
      bitDepth: candidate.bitDepth === 16 ? 16 : 8,
      activeLayerId: typeof candidate.activeLayerId === 'string' ? candidate.activeLayerId : candidate.layers[0].id,
      layers: candidate.layers,
      updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}
