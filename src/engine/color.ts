export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSL {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

export interface HSB {
  h: number; // 0-360
  s: number; // 0-100
  b: number; // 0-100
}

export interface CMYK {
  c: number; // 0-100
  m: number; // 0-100
  y: number; // 0-100
  k: number; // 0-100
}

export function clampByte(v: number): number {
  if (v < 0) return 0;
  if (v > 255) return 255;
  return Math.round(v);
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl(r: number, g: number, b: number): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;
  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb(h: number, s: number, l: number): RGB {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0, g1 = 0, b1 = 0;

  if (hn < 60) {
    r1 = c; g1 = x; b1 = 0;
  } else if (hn < 120) {
    r1 = x; g1 = c; b1 = 0;
  } else if (hn < 180) {
    r1 = 0; g1 = c; b1 = x;
  } else if (hn < 240) {
    r1 = 0; g1 = x; b1 = c;
  } else if (hn < 300) {
    r1 = x; g1 = 0; b1 = c;
  } else {
    r1 = c; g1 = 0; b1 = x;
  }

  return {
    r: clampByte((r1 + m) * 255),
    g: clampByte((g1 + m) * 255),
    b: clampByte((b1 + m) * 255),
  };
}

export function rgbToHsb(r: number, g: number, b: number): HSB {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : delta / max;
  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    b: Math.round(max * 100),
  };
}

export function hsbToRgb(h: number, s: number, b: number): RGB {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const bn = Math.max(0, Math.min(100, b)) / 100;
  const c = bn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = bn - c;
  let r1 = 0, g1 = 0, b1 = 0;
  if (hn < 60) { r1 = c; g1 = x; }
  else if (hn < 120) { r1 = x; g1 = c; }
  else if (hn < 180) { g1 = c; b1 = x; }
  else if (hn < 240) { g1 = x; b1 = c; }
  else if (hn < 300) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  return {
    r: clampByte((r1 + m) * 255),
    g: clampByte((g1 + m) * 255),
    b: clampByte((b1 + m) * 255),
  };
}

export function rgbToCmyk(r: number, g: number, b: number): CMYK {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: Math.round(((1 - rn - k) / (1 - k)) * 100),
    m: Math.round(((1 - gn - k) / (1 - k)) * 100),
    y: Math.round(((1 - bn - k) / (1 - k)) * 100),
    k: Math.round(k * 100),
  };
}

export const PHOTOSHOP_SWATCHES: string[] = [
  '#ffffff', '#e6e6e6', '#b3b3b3', '#808080', '#4d4d4d', '#262626', '#000000',
  '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981',
  '#14b8a6', '#06b6d4', '#0ea5e9', '#31a8ff', '#3b82f6', '#6366f1', '#8b5cf6',
  '#a855f7', '#d946ef', '#ec4899', '#f43f5e', '#fb7185', '#fdba74', '#fde047',
  '#86efac', '#67e8f9', '#93c5fd', '#c4b5fd', '#f9a8d4', '#7f1d1d', '#7c2d12',
  '#713f12', '#14532d', '#134e4a', '#1e3a8a', '#312e81', '#581c87', '#831843',
];

export interface GradientPreset {
  id: string;
  name: string;
  stops: Array<{ offset: number; color: string }>;
}

export const GRADIENT_PRESETS: GradientPreset[] = [
  { id: 'fg-bg', name: 'Foreground to Background', stops: [{ offset: 0, color: '#ffffff' }, { offset: 1, color: '#000000' }] },
  { id: 'golden-hour', name: 'Golden Hour', stops: [{ offset: 0, color: '#f59e0b' }, { offset: 0.5, color: '#ea580c' }, { offset: 1, color: '#1e1b4b' }] },
  { id: 'ocean-slate', name: 'Nordic Slate', stops: [{ offset: 0, color: '#0ea5e9' }, { offset: 1, color: '#0f172a' }] },
  { id: 'studio-neutral', name: 'Studio Gray', stops: [{ offset: 0, color: '#e5e5e5' }, { offset: 1, color: '#262626' }] },
  { id: 'emerald-mist', name: 'Forest Mist', stops: [{ offset: 0, color: '#10b981' }, { offset: 1, color: '#064e3b' }] },
  { id: 'crimson-dusk', name: 'Crimson Dusk', stops: [{ offset: 0, color: '#f43f5e' }, { offset: 1, color: '#3b0764' }] },
];

export interface ColorHarmonies {
  complementary: string[];
  analogous: string[];
  triadic: string[];
  splitComplementary: string[];
  valueRamp: string[];
}

export function computeColorHarmonies(hex: string): ColorHarmonies {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const atHue = (deltaH: number, sat = hsl.s, light = hsl.l) => {
    const c = hslToRgb(hsl.h + deltaH, sat, light);
    return rgbToHex(c.r, c.g, c.b);
  };

  return {
    complementary: [atHue(0), atHue(180)],
    analogous: [atHue(-30), atHue(-15), atHue(0), atHue(15), atHue(30)],
    triadic: [atHue(0), atHue(120), atHue(240)],
    splitComplementary: [atHue(0), atHue(150), atHue(210)],
    valueRamp: [
      atHue(0, Math.max(10, hsl.s - 10), Math.min(92, hsl.l + 32)),
      atHue(0, hsl.s, Math.min(82, hsl.l + 16)),
      atHue(0, hsl.s, hsl.l),
      atHue(0, Math.min(100, hsl.s + 6), Math.max(18, hsl.l - 16)),
      atHue(0, Math.min(100, hsl.s + 10), Math.max(8, hsl.l - 32)),
    ],
  };
}

