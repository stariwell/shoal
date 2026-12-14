/**
 * Kubelka-Munk Subtractive Optical Pigment Mixing Engine (Rebelle Studio Technology)
 *
 * Unlike naive sRGB linear interpolation (where Blue + Yellow produces muddy Gray),
 * Kubelka-Munk models light absorption (K) and scattering (S) through physical paint
 * pigments across visible spectral bands so Blue + Yellow genuinely mixes into
 * luminous natural Green, Red + Blue into deep Violet, and Crimson + Yellow into
 * vivid Vermilion Orange.
 */

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

/**
 * 7-band spectral reflectance curves approximating artist primary pigments
 * (Ultramarine Blue, Hansa Yellow, Quinacridone Red, Titanium White, Ivory Black)
 * mapped cleanly from sRGB via smooth spectral basis functions.
 */
// Physical 7-band reflectance curves (400nm..700nm) for artist primary pigments:
// Cyan-Blue reflects blue+green and absorbs red; Hansa Yellow reflects green+red and absorbs blue;
// Quinacridone Red reflects red and absorbs blue+green.
const BANDS = 7;
const SPEC_BLUE = [0.88, 0.86, 0.46, 0.28, 0.05, 0.02, 0.02];
const SPEC_YELLOW = [0.02, 0.03, 0.48, 0.94, 0.98, 0.98, 0.96];
const SPEC_RED = [0.10, 0.06, 0.02, 0.04, 0.22, 0.92, 0.96];
const SPEC_WHITE = [0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98];
const SPEC_BLACK = [0.04, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04];

// Integration weights projecting a 7-band reflectance spectrum back to linear RGB
const R_PROJ = [0.0, 0.0, 0.0, 0.02, 0.18, 0.45, 0.35];
const G_PROJ = [0.0, 0.02, 0.24, 0.50, 0.22, 0.02, 0.0];
const B_PROJ = [0.42, 0.44, 0.14, 0.0, 0.0, 0.0, 0.0];

function srgbToLinear(c: number): number {
  const v = Math.max(0, Math.min(1, c / 255));
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

/**
 * Kubelka-Munk absorption-to-scattering ratio: K/S = (1 - R)^2 / (2R)
 */
function reflectanceToKS(refl: number): number {
  const r = Math.max(0.004, Math.min(0.996, refl));
  const oneMinus = 1 - r;
  return (oneMinus * oneMinus) / (2 * r);
}

/**
 * Inverse Kubelka-Munk: R = 1 + (K/S) - sqrt((K/S)^2 + 2*(K/S))
 */
function ksToReflectance(ks: number): number {
  const k = Math.max(0, ks);
  const refl = 1 + k - Math.sqrt(k * k + 2 * k);
  return Math.max(0.004, Math.min(0.996, refl));
}

const KS_BLUE = SPEC_BLUE.map(reflectanceToKS);
const KS_YELLOW = SPEC_YELLOW.map(reflectanceToKS);
const KS_RED = SPEC_RED.map(reflectanceToKS);
const KS_WHITE = SPEC_WHITE.map(reflectanceToKS);
const KS_BLACK = SPEC_BLACK.map(reflectanceToKS);

/**
 * Decomposes an sRGB color into physical RYB + White + Black pigment concentrations
 * summing to 1.0 (Mixbox / Rebelle style latent pigment decomposition).
 */
function rgbToPigmentWeights(r: number, g: number, b: number): [number, number, number, number, number] {
  const sr = Math.max(0, Math.min(1, r / 255));
  const sg = Math.max(0, Math.min(1, g / 255));
  const sb = Math.max(0, Math.min(1, b / 255));

  const wWhite = Math.min(sr, sg, sb);
  const wBlack = 1 - Math.max(sr, sg, sb);

  const cr = sr - wWhite;
  const cg = sg - wWhite;
  const cb = sb - wWhite;

  // Subtractive primaries in perceptual sRGB space:
  // Warm yellow maps predominantly to Yellow; crimson reds trim minor magenta-blue undertone
  // so Crimson + Yellow mixes into luminous Vermilion Orange instead of muddy olive.
  const pureGreen = Math.max(0, cg - Math.max(cr, cb));
  const yellow = Math.min(cr, cg * 1.18) + pureGreen * 0.52;
  const red = Math.max(0, cr - cg * 1.18);
  const blue = Math.max(0, cb - cr * 0.28) + pureGreen * 0.48;

  // Natural subtractive greens have lower peak luminance than yellow/cyan without containing black paint;
  // compensate wBlack by chromatic green presence & perceptual squared falloff so repeated wet mixes stay luminous!
  const chromaStrength = Math.min(1, blue + yellow + red);
  const adjustedBlack = Math.max(0, wBlack - pureGreen * 0.55) * (1 - chromaStrength * 0.45);
  const effectiveBlack = adjustedBlack * adjustedBlack * 0.42;

  const total = blue + yellow + red + wWhite * 0.72 + effectiveBlack;
  if (total <= 1e-6) return [0, 0, 0, 0, 1];
  return [blue / total, yellow / total, red / total, (wWhite * 0.72) / total, effectiveBlack / total];
}

function pigmentWeightsToLinearRgb(w: [number, number, number, number, number]): [number, number, number] {
  let lr = 0;
  let lg = 0;
  let lb = 0;
  for (let i = 0; i < BANDS; i++) {
    const ks =
      w[0] * KS_BLUE[i] +
      w[1] * KS_YELLOW[i] +
      w[2] * KS_RED[i] +
      w[3] * KS_WHITE[i] +
      w[4] * KS_BLACK[i];
    const refl = ksToReflectance(ks);
    lr += refl * R_PROJ[i];
    lg += refl * G_PROJ[i];
    lb += refl * B_PROJ[i];
  }
  return [lr, lg, lb];
}

/**
 * Mixes two sRGB colors using Kubelka-Munk subtractive pigment optics with exact Mixbox
 * linear residual conservation (guarantees 100% idempotence `mix(c, c, t) === c`, exact
 * gamut preservation across repeated wet brush dabs, and physical subtractive mixing where
 * Blue + Yellow -> luminous Green, Crimson + Yellow -> vivid Orange, Red + White -> Rose Pink).
 */
export function mixPigmentsKubelkaMunk(a: RgbColor, b: RgbColor, ratio: number): RgbColor {
  const t = Math.max(0, Math.min(1, ratio));
  if (t <= 0.001) return { ...a };
  if (t >= 0.999) return { ...b };

  const wA = rgbToPigmentWeights(a.r, a.g, a.b);
  const wB = rgbToPigmentWeights(b.r, b.g, b.b);

  // Mixbox residual conservation: exact linear delta between input color and projected K-M basis
  const [projAR, projAG, projAB] = pigmentWeightsToLinearRgb(wA);
  const [projBR, projBG, projBB] = pigmentWeightsToLinearRgb(wB);
  const resAR = srgbToLinear(a.r) - projAR;
  const resAG = srgbToLinear(a.g) - projAG;
  const resAB = srgbToLinear(a.b) - projAB;
  const resBR = srgbToLinear(b.r) - projBR;
  const resBG = srgbToLinear(b.g) - projBG;
  const resBB = srgbToLinear(b.b) - projBB;

  const wMix: [number, number, number, number, number] = [
    wA[0] * (1 - t) + wB[0] * t,
    wA[1] * (1 - t) + wB[1] * t,
    wA[2] * (1 - t) + wB[2] * t,
    wA[3] * (1 - t) + wB[3] * t,
    wA[4] * (1 - t) + wB[4] * t,
  ];
  const [mixR, mixG, mixB] = pigmentWeightsToLinearRgb(wMix);

  const finalR = mixR + (resAR * (1 - t) + resBR * t);
  const finalG = mixG + (resAG * (1 - t) + resBG * t);
  const finalB = mixB + (resAB * (1 - t) + resBB * t);

  return {
    r: linearToSrgb(finalR),
    g: linearToSrgb(finalG),
    b: linearToSrgb(finalB),
  };
}

/**
 * Computes watercolor pigment granulation alpha modulation.
 * Higher `granulation` causes pigment particles to pool inside dark paper valleys
 * (low `paperHeight`) and leave bright paper tooth peaks translucent.
 */
export function computeGranulationFactor(paperHeight01: number, granulation01: number): number {
  const g = Math.max(0, Math.min(1, granulation01));
  if (g <= 0.001) return 1;
  const valley = 1 - Math.max(0, Math.min(1, paperHeight01));
  // Steep contrast curve mimics heavy mineral pigments (Ultramarine / Burnt Sienna) settling in cold-press valleys
  const pooled = Math.pow(valley, 1.35) * 1.45;
  return Math.max(0.12, Math.min(1.35, 1 - g + g * pooled));
}

/**
 * Computes Krita-style velocity-to-size multiplier.
 * `velocityPxPerMs` in [0, 3+], `sensitivity` in [-100, 100]:
 * - Negative sensitivity (classic inking): faster flicks produce thinner tapered lines.
 * - Positive sensitivity (splatter/calligraphy): faster strokes flare wider.
 */
export function computeVelocitySizeMultiplier(velocityPxPerMs: number, sensitivity: number): number {
  if (!sensitivity) return 1;
  const clampedV = Math.max(0, Math.min(2.5, velocityPxPerMs)) / 2.5; // 0..1
  const s = Math.max(-100, Math.min(100, sensitivity)) / 100;
  if (s < 0) {
    // Thin out up to 78% at max speed
    return Math.max(0.22, 1 + s * clampedV * 0.78);
  }
  // Flare up to +85% at max speed
  return Math.min(1.85, 1 + s * clampedV * 0.85);
}
