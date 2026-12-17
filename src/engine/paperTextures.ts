/**
 * Physical Artist Paper & Canvas Surface Engine (Rebelle 5 / Corel Painter Grade)
 *
 * Synthesizes 10 tileable, deterministic 256×256 physical surface heightmaps
 * with raking-light normal shading, archival paper tones, tactile swatch previews,
 * and O(1) height lookups for watercolor granulation, charcoal, pastel, and impasto brushes.
 */
import type { BrushTextureId, CanvasPaperPresetId, CanvasPaperSettings } from '../types/editor';

export interface CanvasPaperPreset {
  id: CanvasPaperPresetId;
  name: string;
  shortName: string;
  category: 'Studio' | 'Watercolor' | 'Fine Art Paper' | 'Canvas & Linen' | 'Specialty';
  gsm: string;
  description: string;
  /** Archival warm/natural paper base hex color */
  paperTintHex: string;
  /** Default tooth contrast when selected */
  defaultStrength: number;
  /** Default tiling scale (%) */
  defaultScale: number;
  /** Default raking light relief (%) */
  defaultReliefLight: number;
  /** Corresponding brush grain texture id */
  brushTextureId: BrushTextureId;
}

export const CANVAS_PAPER_PRESETS: CanvasPaperPreset[] = [
  {
    id: 'smooth-studio',
    name: 'Smooth Studio Digital',
    shortName: 'Smooth',
    category: 'Studio',
    gsm: 'Digital',
    description: 'Pure neutral smooth surface with zero paper grain for crisp UI, vector, and photo retouching.',
    paperTintHex: '#ffffff',
    defaultStrength: 0,
    defaultScale: 100,
    defaultReliefLight: 0,
    brushTextureId: 'none',
  },
  {
    id: 'cold-press-300',
    name: 'Cold-Press Watercolor 300gsm',
    shortName: 'Cold-Press',
    category: 'Watercolor',
    gsm: '300 gsm',
    description: 'Classic semi-rough organic dimpled cotton tooth that pools watercolor pigment naturally in valleys.',
    paperTintHex: '#fbf8f1',
    defaultStrength: 58,
    defaultScale: 110,
    defaultReliefLight: 55,
    brushTextureId: 'watercolor-paper',
  },
  {
    id: 'rough-watercolor-640',
    name: 'Rough Watercolor 640gsm',
    shortName: 'Rough WC',
    category: 'Watercolor',
    gsm: '640 gsm',
    description: 'Heavyweight deep cratered tooth for expressive dry-brush sparkle and heavy mineral granulation.',
    paperTintHex: '#f8f3e8',
    defaultStrength: 78,
    defaultScale: 135,
    defaultReliefLight: 72,
    brushTextureId: 'rough-watercolor',
  },
  {
    id: 'fabriano-artistico',
    name: 'Fabriano Artistico Traditional',
    shortName: 'Fabriano',
    category: 'Watercolor',
    gsm: '300 gsm',
    description: 'Italian mould-made 100% cotton rag with refined soft-undulating felt grain and warm traditional white tone.',
    paperTintHex: '#f9f5eb',
    defaultStrength: 62,
    defaultScale: 105,
    defaultReliefLight: 60,
    brushTextureId: 'fabriano',
  },
  {
    id: 'arches-cotton',
    name: 'Arches 100% Cotton Rag',
    shortName: 'Arches',
    category: 'Fine Art Paper',
    gsm: '300 gsm',
    description: 'Cylinder-mould French cotton paper sized with natural gelatin — crisp cellular peaks and luminous wash lift.',
    paperTintHex: '#faf6ee',
    defaultStrength: 66,
    defaultScale: 115,
    defaultReliefLight: 64,
    brushTextureId: 'arches',
  },
  {
    id: 'hot-press-satin',
    name: 'Hot-Press Satin Paper',
    shortName: 'Hot-Press',
    category: 'Fine Art Paper',
    gsm: '300 gsm',
    description: 'Pressed smooth satin-velvet cotton surface with delicate micro-tooth ideal for botanicals, ink, and gouache.',
    paperTintHex: '#fcfaf4',
    defaultStrength: 34,
    defaultScale: 85,
    defaultReliefLight: 30,
    brushTextureId: 'hot-press',
  },
  {
    id: 'oil-canvas',
    name: 'Primed Oil Canvas (Duck)',
    shortName: 'Oil Canvas',
    category: 'Canvas & Linen',
    gsm: '420 gsm',
    description: 'Gesso-primed medium cotton duck weave with authentic warp & weft threads that catch oil impasto ridges.',
    paperTintHex: '#f6f2e9',
    defaultStrength: 68,
    defaultScale: 100,
    defaultReliefLight: 66,
    brushTextureId: 'canvas',
  },
  {
    id: 'belgian-linen',
    name: 'Belgian Fine Linen',
    shortName: 'Belgian Linen',
    category: 'Canvas & Linen',
    gsm: '380 gsm',
    description: 'Museum-grade oil-primed flax weave with tight organic yarn slubs and warm raw-linen undertone.',
    paperTintHex: '#efe8da',
    defaultStrength: 64,
    defaultScale: 95,
    defaultReliefLight: 62,
    brushTextureId: 'belgian-linen',
  },
  {
    id: 'laid-pastel',
    name: 'Ingres Laid Charcoal & Pastel',
    shortName: 'Laid Pastel',
    category: 'Specialty',
    gsm: '160 gsm',
    description: 'Classic European laid paper with fine horizontal rib ridges and subtle vertical chain lines that grip chalk & pastel.',
    paperTintHex: '#f3ede0',
    defaultStrength: 70,
    defaultScale: 100,
    defaultReliefLight: 65,
    brushTextureId: 'laid-pastel',
  },
  {
    id: 'japanese-washi',
    name: 'Handmade Kozo Washi',
    shortName: 'Kozo Washi',
    category: 'Specialty',
    gsm: '90 gsm',
    description: 'Artisan Japanese mulberry paper infused with organic drifting kozo fibers and warm cream translucency.',
    paperTintHex: '#f6efe0',
    defaultStrength: 54,
    defaultScale: 120,
    defaultReliefLight: 48,
    brushTextureId: 'washi',
  },
];

export function createDefaultCanvasPaperSettings(
  presetId: CanvasPaperPresetId = 'smooth-studio',
): CanvasPaperSettings {
  const preset = CANVAS_PAPER_PRESETS.find((p) => p.id === presetId) || CANVAS_PAPER_PRESETS[0];
  return {
    presetId: preset.id,
    strength: preset.defaultStrength,
    scale: preset.defaultScale,
    tintStrength: preset.id === 'smooth-studio' ? 0 : 45,
    reliefLight: preset.defaultReliefLight,
    coupleWithBrushes: preset.id !== 'smooth-studio',
  };
}

export function getCanvasPaperPreset(presetId: CanvasPaperPresetId): CanvasPaperPreset {
  return CANVAS_PAPER_PRESETS.find((p) => p.id === presetId) || CANVAS_PAPER_PRESETS[0];
}

// Fast deterministic tileable 2D value noise (periodic over `period`)
function hash2i(ix: number, iy: number, seed: number): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967295;
}

function periodicNoise(x: number, y: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const fx = px - x0;
  const fy = py - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2i(x0, y0, seed);
  const b = hash2i(x1, y0, seed);
  const c = hash2i(x0, y1, seed);
  const d = hash2i(x1, y1, seed);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

function fbmPeriodic(nx: number, ny: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise(nx * freq, ny * freq, freq, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0.5;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

const heightmapCache = new Map<string, Float32Array>();

/**
 * Generates a tileable 2D physical heightmap [0..1] for any of the 10 artist paper surfaces.
 */
export function generatePaperHeightmap(presetId: CanvasPaperPresetId, size = 256): Float32Array {
  const key = `${presetId}:${size}`;
  const cached = heightmapCache.get(key);
  if (cached) return cached;

  const map = new Float32Array(size * size);
  if (presetId === 'smooth-studio') {
    map.fill(0.5);
    heightmapCache.set(key, map);
    return map;
  }

  // Pre-generate organic fiber strokes for Japanese Kozo Washi
  const washiFibers: Array<{ x0: number; y0: number; dx: number; dy: number; width: number; amp: number }> = [];
  if (presetId === 'japanese-washi') {
    for (let i = 0; i < 68; i++) {
      const ang = hash2i(i, 1, 701) * Math.PI * 2;
      const len = 0.08 + hash2i(i, 2, 701) * 0.24;
      washiFibers.push({
        x0: hash2i(i, 3, 701),
        y0: hash2i(i, 4, 701),
        dx: Math.cos(ang) * len,
        dy: Math.sin(ang) * len,
        width: 0.004 + hash2i(i, 5, 701) * 0.006,
        amp: 0.22 + hash2i(i, 6, 701) * 0.24,
      });
    }
  }

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      let h = 0.5;

      if (presetId === 'cold-press-300') {
        // Organic dimpled watercolor cold-press: medium felt peaks + fine cotton micro-grain
        const warpX = (fbmPeriodic(nx, ny, 8, 2, 11) - 0.5) * 0.05;
        const warpY = (fbmPeriodic(nx, ny, 8, 2, 23) - 0.5) * 0.05;
        const dimples = fbmPeriodic(nx + warpX, ny + warpY, 16, 3, 101);
        const micro = periodicNoise(nx * 64, ny * 64, 64, 131);
        h = dimples * 0.78 + micro * 0.22;
      } else if (presetId === 'rough-watercolor-640') {
        // Heavy 640gsm rough watercolor: bold cratered valleys and steep granular peaks
        const warpX = (fbmPeriodic(nx, ny, 6, 2, 31) - 0.5) * 0.09;
        const warpY = (fbmPeriodic(nx, ny, 6, 2, 47) - 0.5) * 0.09;
        const coarse = fbmPeriodic(nx + warpX, ny + warpY, 10, 4, 211);
        // Enhance valley/peak contrast for dramatic dry-brush catch
        const sculpted = coarse < 0.5 ? Math.pow(coarse * 2, 1.45) * 0.5 : 1 - Math.pow((1 - coarse) * 2, 1.35) * 0.5;
        const grit = periodicNoise(nx * 48, ny * 48, 48, 229);
        h = sculpted * 0.84 + grit * 0.16;
      } else if (presetId === 'fabriano-artistico') {
        // Fabriano Artistico: Italian mould-made subtle directional cotton wave + fine pebbled felt tooth
        const mouldWave = Math.sin(ny * Math.PI * 16 + fbmPeriodic(nx, ny, 8, 2, 307) * 2.4) * 0.09;
        const felt = fbmPeriodic(nx, ny, 20, 3, 313);
        const cotton = fbmPeriodic(nx, ny, 40, 2, 331);
        h = 0.5 + mouldWave + (felt - 0.5) * 0.72 + (cotton - 0.5) * 0.34;
      } else if (presetId === 'arches-cotton') {
        // Arches 100% Cotton: rounded organic gelatin-sized cellular dimples
        const w1 = fbmPeriodic(nx, ny, 14, 3, 401);
        const w2 = fbmPeriodic(nx + 0.13, ny + 0.27, 28, 2, 419);
        const cellular = 1 - Math.abs(w1 * 2 - 1) * 0.55;
        h = cellular * 0.55 + w2 * 0.45;
      } else if (presetId === 'hot-press-satin') {
        // Hot-Press Satin: silky fine micro-grain with gentle subtle paper clouding
        const cloud = fbmPeriodic(nx, ny, 8, 2, 503);
        const satin = fbmPeriodic(nx, ny, 48, 2, 521);
        h = 0.32 + cloud * 0.22 + satin * 0.26;
      } else if (presetId === 'oil-canvas') {
        // Primed cotton duck weave: crisp over-under basketweave threads with subtle gesso irregularity
        const threads = 28;
        const tx = nx * threads;
        const ty = ny * threads;
        const cellX = Math.floor(tx);
        const cellY = Math.floor(ty);
        const warp = Math.sin(tx * Math.PI * 2) * 0.5 + 0.5;
        const weft = Math.sin(ty * Math.PI * 2) * 0.5 + 0.5;
        const over = (cellX + cellY) % 2 === 0;
        const weave = over ? warp * 0.76 + weft * 0.24 : weft * 0.76 + warp * 0.24;
        const gesso = fbmPeriodic(nx, ny, 12, 2, 601);
        h = weave * 0.78 + gesso * 0.22;
      } else if (presetId === 'belgian-linen') {
        // Belgian Fine Linen: tight woven flax threads with natural organic thickness variations (slubs)
        const threadsX = 36;
        const threadsY = 34;
        const slubX = fbmPeriodic(nx, ny * 0.25, 8, 2, 641);
        const slubY = fbmPeriodic(nx * 0.25, ny, 8, 2, 653);
        const warp = Math.sin(nx * threadsX * Math.PI * 2) * 0.5 + 0.5;
        const weft = Math.sin(ny * threadsY * Math.PI * 2) * 0.5 + 0.5;
        const over = (Math.floor(nx * threadsX) + Math.floor(ny * threadsY)) % 2 === 0;
        const baseWeave = over ? warp * (0.65 + slubX * 0.35) : weft * (0.65 + slubY * 0.35);
        const organic = periodicNoise(nx * 64, ny * 64, 64, 677);
        h = baseWeave * 0.74 + organic * 0.26;
      } else if (presetId === 'laid-pastel') {
        // Ingres Laid Charcoal & Pastel: prominent horizontal laid ribs + periodic vertical chain lines
        const laidRib = Math.sin(ny * Math.PI * 2 * 44) * 0.5 + 0.5;
        const chainLine = Math.pow(Math.max(0, Math.cos(nx * Math.PI * 2 * 6)), 18);
        const rag = fbmPeriodic(nx, ny, 24, 3, 733);
        h = laidRib * 0.52 + rag * 0.38 - chainLine * 0.26;
      } else if (presetId === 'japanese-washi') {
        // Handmade Kozo Washi: soft cloudy pulp base + organic embedded kozo mulberry fibers
        const pulp = fbmPeriodic(nx, ny, 12, 3, 809);
        const fine = fbmPeriodic(nx, ny, 36, 2, 823);
        let fiberBoost = 0;
        for (let i = 0; i < washiFibers.length; i++) {
          const f = washiFibers[i];
          // Tiled shortest distance to segment
          let rx = nx - f.x0;
          let ry = ny - f.y0;
          if (rx > 0.5) rx -= 1;
          else if (rx < -0.5) rx += 1;
          if (ry > 0.5) ry -= 1;
          else if (ry < -0.5) ry += 1;
          const segLen2 = f.dx * f.dx + f.dy * f.dy + 1e-6;
          const t = Math.max(0, Math.min(1, (rx * f.dx + ry * f.dy) / segLen2));
          const dist = Math.hypot(rx - f.dx * t, ry - f.dy * t);
          if (dist < f.width) {
            const w = 1 - dist / f.width;
            fiberBoost = Math.max(fiberBoost, w * f.amp);
          }
        }
        h = pulp * 0.54 + fine * 0.24 + fiberBoost;
      }

      map[y * size + x] = clamp01(h);
    }
  }

  heightmapCache.set(key, map);
  return map;
}

/**
 * Active global document paper reference so brushes with `coupleWithBrushes` sample the
 * exact physical paper heightmap in real time without changing every brush signature.
 */
let activeDocumentPaperState: CanvasPaperSettings = createDefaultCanvasPaperSettings('smooth-studio');

export function setActiveDocumentPaper(settings: CanvasPaperSettings): void {
  activeDocumentPaperState = { ...settings };
}

export function getActiveDocumentPaper(): CanvasPaperSettings {
  return activeDocumentPaperState;
}

/**
 * Fast O(1) height lookup [0..1] for watercolor granulation, dry brush, charcoal, and oil impasto.
 */
export function samplePaperHeightAt(
  presetId: CanvasPaperPresetId,
  x: number,
  y: number,
  scalePct = 100,
): number {
  if (presetId === 'smooth-studio') return 0.5;
  const size = 256;
  const map = generatePaperHeightmap(presetId, size);
  const invScale = 100 / Math.max(25, scalePct);
  const tx = ((Math.floor(x * invScale) % size) + size) % size;
  const ty = ((Math.floor(y * invScale) % size) + size) % size;
  return map[ty * size + tx];
}

/**
 * Maps a BrushTextureId to a CanvasPaperPresetId when using any of the physical artist papers.
 */
export function brushTextureToPaperPreset(textureId: BrushTextureId): CanvasPaperPresetId | null {
  switch (textureId) {
    case 'watercolor-paper':
      return 'cold-press-300';
    case 'rough-watercolor':
      return 'rough-watercolor-640';
    case 'fabriano':
      return 'fabriano-artistico';
    case 'arches':
      return 'arches-cotton';
    case 'hot-press':
      return 'hot-press-satin';
    case 'canvas':
      return 'oil-canvas';
    case 'belgian-linen':
      return 'belgian-linen';
    case 'laid-pastel':
      return 'laid-pastel';
    case 'washi':
      return 'japanese-washi';
    default:
      return null;
  }
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const reliefTileCache = new Map<string, HTMLCanvasElement>();
const previewUrlCache = new Map<CanvasPaperPresetId, string>();

/**
 * Builds a seamless 256×256 neutral-centered raking-light paper relief canvas for live compositing.
 * Light direction comes from top-left (-45°) so paper tooth peaks catch subtle light and valleys deepen softly.
 */
export function getPaperReliefTile(settings: CanvasPaperSettings): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || settings.presetId === 'smooth-studio') return null;
  const qStr = Math.round(settings.strength / 4) * 4;
  const qRel = Math.round(settings.reliefLight / 5) * 5;
  const qTint = Math.round(settings.tintStrength / 5) * 5;
  const key = `${settings.presetId}|${qStr}|${qRel}|${qTint}`;
  const hit = reliefTileCache.get(key);
  if (hit) return hit;

  const size = 256;
  const map = generatePaperHeightmap(settings.presetId, size);
  const preset = getCanvasPaperPreset(settings.presetId);
  const [tr, tg, tb] = parseHexRgb(preset.paperTintHex);

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const d = img.data;
  const str = Math.max(0, Math.min(1, settings.strength / 100));
  const rel = Math.max(0, Math.min(1, settings.reliefLight / 100));
  const tintAmt = Math.max(0, Math.min(1, settings.tintStrength / 100));

  for (let y = 0; y < size; y++) {
    const yU = (y - 1 + size) % size;
    const yD = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xL = (x - 1 + size) % size;
      const xR = (x + 1) % size;
      const h = map[y * size + x];
      const gx = map[y * size + xR] - map[y * size + xL];
      const gy = map[yD * size + x] - map[yU * size + x];
      // Directional top-left raking light normal dot product
      const slopeShade = (-gx * 0.72 - gy * 0.72) * 140 * rel * str;
      // Ambient occlusion in paper valleys
      const valleyAo = (h - 0.5) * 48 * str;
      // Multiply-ready brightness centered softly below 255 so bright highlights remain luminous
      const delta = slopeShade + valleyAo;

      const baseR = 255 + (tr - 255) * tintAmt;
      const baseG = 255 + (tg - 255) * tintAmt;
      const baseB = 255 + (tb - 255) * tintAmt;

      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, Math.round(baseR + delta)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(baseG + delta)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(baseB + delta)));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  if (reliefTileCache.size > 24) {
    const oldest = reliefTileCache.keys().next().value;
    if (oldest) reliefTileCache.delete(oldest);
  }
  reliefTileCache.set(key, c);
  return c;
}

/**
 * Generates a cached tactile visual swatch thumbnail (data URL) for Paper Surface pickers.
 */
export function getPaperPreviewDataUrl(presetId: CanvasPaperPresetId): string {
  const hit = previewUrlCache.get(presetId);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';

  const preset = getCanvasPaperPreset(presetId);
  const w = 96;
  const h = 56;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = preset.paperTintHex;
  ctx.fillRect(0, 0, w, h);

  if (presetId !== 'smooth-studio') {
    // Exaggerate raking light slightly in tiny swatch so users immediately see the paper tooth character
    const tile = getPaperReliefTile({
      presetId,
      strength: Math.min(100, Math.max(68, preset.defaultStrength + 24)),
      scale: 100,
      tintStrength: 85,
      reliefLight: Math.min(100, Math.max(75, preset.defaultReliefLight + 20)),
      coupleWithBrushes: true,
    });
    if (tile) {
      ctx.drawImage(tile, 0, 0, 144, 84, 0, 0, w, h);
    }
  } else {
    // Crisp neutral studio gradient
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#f1f5f9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  const url = c.toDataURL('image/png');
  previewUrlCache.set(presetId, url);
  return url;
}

/**
 * Composites the document's live physical paper tooth & archival surface tone non-destructively.
 */
export function applyPaperTextureToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings?: CanvasPaperSettings,
): void {
  if (!settings || settings.presetId === 'smooth-studio') return;
  if (settings.strength <= 0 && settings.tintStrength <= 0) return;
  const tile = getPaperReliefTile(settings);
  if (!tile) return;

  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;

  const scaleFactor = Math.max(0.4, Math.min(3.0, settings.scale / 100));
  ctx.save();
  // Multiply blends archival paper tint & valley tooth shading cleanly across strokes & highlights
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = Math.max(0.08, Math.min(1, (settings.strength + settings.tintStrength * 0.45) / 100));
  ctx.scale(scaleFactor, scaleFactor);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, Math.ceil(width / scaleFactor), Math.ceil(height / scaleFactor));
  ctx.restore();
}
