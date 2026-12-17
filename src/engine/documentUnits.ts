import type {
  BitDepth,
  CanvasPaperPresetId,
  ColorMode,
  ColorProfile,
  DocumentBackgroundType,
  DocumentUnit,
  ResolutionUnit,
} from '../types/editor';

export interface DocumentPreset {
  id: string;
  label: string;
  category: 'Print' | 'Web' | 'Social' | 'Illustration' | 'Film';
  width: number;
  height: number;
  unit: DocumentUnit;
  dpi: number;
  colorMode?: ColorMode;
  bg?: DocumentBackgroundType;
  paperPreset?: CanvasPaperPresetId;
}

export const DOCUMENT_UNIT_LABELS: Record<DocumentUnit, string> = {
  px: 'Pixels (px)',
  in: 'Inches (in)',
  cm: 'Centimeters (cm)',
  mm: 'Millimeters (mm)',
  pt: 'Points (pt)',
  pc: 'Picas (pc)',
};

export const DOCUMENT_PRESETS: DocumentPreset[] = [
  // Illustration & Blank Artboards
  { id: 'blank-hd', label: 'Canvas 1080p HD', category: 'Illustration', width: 1920, height: 1080, unit: 'px', dpi: 300, bg: 'white' },
  { id: 'square-2k', label: '2K Illustration Square', category: 'Illustration', width: 2048, height: 2048, unit: 'px', dpi: 300, bg: 'white' },
  { id: 'square-4k', label: '4K Master Illustration', category: 'Illustration', width: 4096, height: 4096, unit: 'px', dpi: 300, bg: 'white' },
  { id: 'comic-us', label: 'Comic Book Page (US)', category: 'Illustration', width: 6.625, height: 10.25, unit: 'in', dpi: 300, bg: 'white' },
  { id: 'manga-b4', label: 'Manga Manuscript B4', category: 'Illustration', width: 257, height: 364, unit: 'mm', dpi: 300, bg: 'white' },

  // Print
  { id: 'print-a4', label: 'A4 Print Sheet', category: 'Print', width: 210, height: 297, unit: 'mm', dpi: 300, colorMode: 'CMYK', bg: 'white' },
  { id: 'print-a3', label: 'A3 Poster', category: 'Print', width: 297, height: 420, unit: 'mm', dpi: 300, colorMode: 'CMYK', bg: 'white' },
  { id: 'print-a5', label: 'A5 Flyer / Zine', category: 'Print', width: 148, height: 210, unit: 'mm', dpi: 300, colorMode: 'CMYK', bg: 'white' },
  { id: 'print-letter', label: 'US Letter (8.5×11 in)', category: 'Print', width: 8.5, height: 11, unit: 'in', dpi: 300, colorMode: 'CMYK', bg: 'white' },
  { id: 'print-4x6', label: '4×6 Photo Print', category: 'Print', width: 4, height: 6, unit: 'in', dpi: 300, bg: 'white' },
  { id: 'print-card', label: 'Business Card', category: 'Print', width: 3.5, height: 2, unit: 'in', dpi: 300, colorMode: 'CMYK', bg: 'white' },

  // Web & UI
  { id: 'web-fhd', label: 'Web Desktop 1920×1080', category: 'Web', width: 1920, height: 1080, unit: 'px', dpi: 72, bg: 'white' },
  { id: 'web-qhd', label: 'Retina 2560×1440', category: 'Web', width: 2560, height: 1440, unit: 'px', dpi: 144, bg: 'white' },
  { id: 'web-ipad', label: 'iPad Pro 12.9"', category: 'Web', width: 2048, height: 2732, unit: 'px', dpi: 264, bg: 'white' },
  { id: 'web-icon', label: 'App Icon 1024×1024', category: 'Web', width: 1024, height: 1024, unit: 'px', dpi: 72, bg: 'transparent' },

  // Social
  { id: 'social-ig-sq', label: 'Instagram Post', category: 'Social', width: 1080, height: 1080, unit: 'px', dpi: 72, bg: 'white' },
  { id: 'social-ig-port', label: 'Instagram Portrait 4:5', category: 'Social', width: 1080, height: 1350, unit: 'px', dpi: 72, bg: 'white' },
  { id: 'social-story', label: 'Story / Reels / TikTok', category: 'Social', width: 1080, height: 1920, unit: 'px', dpi: 72, bg: 'white' },
  { id: 'social-yt', label: 'YouTube Thumbnail', category: 'Social', width: 1280, height: 720, unit: 'px', dpi: 72, bg: 'white' },
  { id: 'social-banner', label: 'X / LinkedIn Header', category: 'Social', width: 1500, height: 500, unit: 'px', dpi: 72, bg: 'white' },

  // Film & Video
  { id: 'film-4k', label: '4K UHD (16:9)', category: 'Film', width: 3840, height: 2160, unit: 'px', dpi: 72, bg: 'black' },
  { id: 'film-scope', label: 'CinemaScope 2.39:1', category: 'Film', width: 2560, height: 1072, unit: 'px', dpi: 72, bg: 'black' },
];

export const MAX_DOCUMENT_PX = 8192;
export const MIN_DOCUMENT_PX = 16;

/**
 * Converts a resolution value into Pixels-Per-Inch (PPI).
 */
export function resolutionToPpi(value: number, resUnit: ResolutionUnit): number {
  const safe = Math.max(1, Number.isFinite(value) ? value : 72);
  return resUnit === 'ppcm' ? safe * 2.54 : safe;
}

/**
 * Converts PPI into the selected display resolution unit.
 */
export function ppiToResolution(ppi: number, resUnit: ResolutionUnit): number {
  const safe = Math.max(1, Number.isFinite(ppi) ? ppi : 72);
  return resUnit === 'ppcm' ? Number((safe / 2.54).toFixed(2)) : Math.round(safe);
}

/**
 * Converts any physical or typographic unit into exact rounded pixels using PPI.
 */
export function unitToPixels(value: number, unit: DocumentUnit, ppi: number): number {
  const safeVal = Math.max(0.01, Number.isFinite(value) ? value : 1);
  const safePpi = Math.max(1, Number.isFinite(ppi) ? ppi : 72);
  let px: number;
  switch (unit) {
    case 'px':
      px = safeVal;
      break;
    case 'in':
      px = safeVal * safePpi;
      break;
    case 'cm':
      px = (safeVal / 2.54) * safePpi;
      break;
    case 'mm':
      px = (safeVal / 25.4) * safePpi;
      break;
    case 'pt':
      px = (safeVal / 72) * safePpi;
      break;
    case 'pc':
      px = (safeVal / 6) * safePpi;
      break;
  }
  return Math.max(MIN_DOCUMENT_PX, Math.min(MAX_DOCUMENT_PX, Math.round(px)));
}

/**
 * Converts a pixel dimension into any target physical/typographic unit using PPI.
 */
export function pixelsToUnit(px: number, unit: DocumentUnit, ppi: number): number {
  const safePx = Math.max(1, Number.isFinite(px) ? px : 1);
  const safePpi = Math.max(1, Number.isFinite(ppi) ? ppi : 72);
  switch (unit) {
    case 'px':
      return Math.round(safePx);
    case 'in':
      return Number((safePx / safePpi).toFixed(3));
    case 'cm':
      return Number(((safePx / safePpi) * 2.54).toFixed(2));
    case 'mm':
      return Number(((safePx / safePpi) * 25.4).toFixed(1));
    case 'pt':
      return Number(((safePx / safePpi) * 72).toFixed(1));
    case 'pc':
      return Number(((safePx / safePpi) * 6).toFixed(2));
  }
}

/**
 * Estimates single raster layer uncompressed RAM footprint in bytes.
 */
export function estimateDocumentMemoryBytes(
  widthPx: number,
  heightPx: number,
  bitDepth: BitDepth = 8,
  colorMode: ColorMode = 'RGB',
): number {
  const channels = colorMode === 'Grayscale' ? 2 : colorMode === 'CMYK' ? 5 : 4;
  const bytesPerChannel = bitDepth === 16 ? 2 : 1;
  return Math.max(0, Math.round(widthPx) * Math.round(heightPx) * channels * bytesPerChannel);
}

export function formatMegabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb.toFixed(1)} MB`;
}

export interface NewDocumentSpec {
  name: string;
  width: number;
  height: number;
  dpi: number;
  bg: DocumentBackgroundType;
  customBgColor?: string;
  colorMode?: ColorMode;
  bitDepth?: BitDepth;
  colorProfile?: ColorProfile;
  paperPreset?: CanvasPaperPresetId;
  templateUrl?: string;
}
