/**
 * Shoal Content-Aware Fill (Inpainting) Engine
 * Seamlessly fills a selected mask region by propagating boundary colors inward
 * via onion-peel priority diffusion with surrounding texture synthesis and smoothing.
 */

const DX8 = [-1, 0, 1, -1, 1, -1, 0, 1];
const DY8 = [-1, -1, -1, 0, 0, 1, 1, 1];
const W8 = [0.707, 1, 0.707, 1, 1, 0.707, 1, 0.707];

/**
 * Performs Content-Aware Fill inside `mask` (1 = fill, 0 = keep) on an RGBA buffer.
 * Returns a new Uint8ClampedArray.
 */
export function contentAwareFill(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Uint8Array,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  const total = width * height;
  if (mask.length !== total) return out;

  // Compute bounding box of masked pixels and collect surrounding ring variance
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let maskCount = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[row + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        maskCount++;
      }
    }
  }

  if (maskCount === 0) return out;

  // Estimate surrounding texture grain amplitude from a 4px collar outside mask
  const pad = 4;
  const rx0 = Math.max(0, minX - pad);
  const ry0 = Math.max(0, minY - pad);
  const rx1 = Math.min(width - 1, maxX + pad);
  const ry1 = Math.min(height - 1, maxY + pad);

  let ringSumR = 0;
  let ringSumG = 0;
  let ringSumB = 0;
  let ringSumA = 0;
  let ringCount = 0;
  const ringSamples: number[] = [];

  for (let y = ry0; y <= ry1; y++) {
    const row = y * width;
    for (let x = rx0; x <= rx1; x++) {
      const p = row + x;
      if (mask[p]) continue;
      const idx = p * 4;
      if (src[idx + 3] < 10) continue;
      ringSumR += src[idx];
      ringSumG += src[idx + 1];
      ringSumB += src[idx + 2];
      ringSumA += src[idx + 3];
      ringCount++;
      if (ringSamples.length < 2048) {
        ringSamples.push(src[idx], src[idx + 1], src[idx + 2]);
      }
    }
  }

  const fallbackR = ringCount > 0 ? Math.round(ringSumR / ringCount) : 128;
  const fallbackG = ringCount > 0 ? Math.round(ringSumG / ringCount) : 128;
  const fallbackB = ringCount > 0 ? Math.round(ringSumB / ringCount) : 128;
  const fallbackA = ringCount > 0 ? Math.round(ringSumA / ringCount) : 255;

  // Measure subtle natural texture standard deviation in surrounding collar
  let varAccum = 0;
  const sampleCount = Math.floor(ringSamples.length / 3);
  for (let s = 0; s < sampleCount; s++) {
    const dr = ringSamples[s * 3] - fallbackR;
    const dg = ringSamples[s * 3 + 1] - fallbackG;
    const db = ringSamples[s * 3 + 2] - fallbackB;
    varAccum += (dr * dr + dg * dg + db * db) / 3;
  }
  const textureSigma = sampleCount > 0 ? Math.min(14, Math.sqrt(varAccum / sampleCount) * 0.35) : 0;

  // Known map: 1 = already known/filled, 0 = still unknown
  const known = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    known[i] = mask[i] ? 0 : 1;
  }

  // Float working buffer for smooth sub-pixel diffusion
  const workR = new Float32Array(total);
  const workG = new Float32Array(total);
  const workB = new Float32Array(total);
  const workA = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    workR[i] = out[idx];
    workG[i] = out[idx + 1];
    workB[i] = out[idx + 2];
    workA[i] = out[idx + 3];
  }

  // Phase 1: Onion-peel inward propagation from boundary to center
  let remaining = maskCount;
  const frontier: number[] = [];
  let safetyIters = Math.max(width, height) + 16;

  while (remaining > 0 && safetyIters-- > 0) {
    frontier.length = 0;
    for (let y = minY; y <= maxY; y++) {
      const row = y * width;
      for (let x = minX; x <= maxX; x++) {
        const p = row + x;
        if (known[p]) continue;
        // Check if adjacent to any known pixel
        let hasKnown = false;
        for (let k = 0; k < 8; k++) {
          const nx = x + DX8[k];
          const ny = y + DY8[k];
          if (nx >= 0 && nx < width && ny >= 0 && ny < height && known[ny * width + nx]) {
            hasKnown = true;
            break;
          }
        }
        if (hasKnown) frontier.push(p);
      }
    }

    if (frontier.length === 0) {
      // Disconnected/full-canvas mask fallback
      for (let y = minY; y <= maxY; y++) {
        const row = y * width;
        for (let x = minX; x <= maxX; x++) {
          const p = row + x;
          if (!known[p]) {
            workR[p] = fallbackR;
            workG[p] = fallbackG;
            workB[p] = fallbackB;
            workA[p] = fallbackA;
            known[p] = 1;
            remaining--;
          }
        }
      }
      break;
    }

    // Fill frontier layer simultaneously
    const nextR = new Float32Array(frontier.length);
    const nextG = new Float32Array(frontier.length);
    const nextB = new Float32Array(frontier.length);
    const nextA = new Float32Array(frontier.length);

    for (let f = 0; f < frontier.length; f++) {
      const p = frontier[f];
      const x = p % width;
      const y = (p - x) / width;
      let wSum = 0;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;

      for (let k = 0; k < 8; k++) {
        const nx = x + DX8[k];
        const ny = y + DY8[k];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const np = ny * width + nx;
        if (!known[np]) continue;
        const w = W8[k];
        wSum += w;
        rSum += workR[np] * w;
        gSum += workG[np] * w;
        bSum += workB[np] * w;
        aSum += workA[np] * w;
      }

      if (wSum > 0) {
        nextR[f] = rSum / wSum;
        nextG[f] = gSum / wSum;
        nextB[f] = bSum / wSum;
        nextA[f] = aSum / wSum;
      } else {
        nextR[f] = fallbackR;
        nextG[f] = fallbackG;
        nextB[f] = fallbackB;
        nextA[f] = fallbackA;
      }
    }

    for (let f = 0; f < frontier.length; f++) {
      const p = frontier[f];
      workR[p] = nextR[f];
      workG[p] = nextG[f];
      workB[p] = nextB[f];
      workA[p] = nextA[f];
      known[p] = 1;
      remaining--;
    }
  }

  // Phase 2: Harmonic Gauss-Seidel relaxation inside mask for silky gradient continuity
  const smoothPasses = Math.min(28, Math.max(8, Math.round(Math.sqrt(maskCount) * 0.25)));
  for (let pass = 0; pass < smoothPasses; pass++) {
    for (let y = minY; y <= maxY; y++) {
      const row = y * width;
      for (let x = minX; x <= maxX; x++) {
        const p = row + x;
        if (!mask[p]) continue;
        let cnt = 0;
        let rs = 0;
        let gs = 0;
        let bs = 0;
        let as = 0;
        if (x > 0) { rs += workR[p - 1]; gs += workG[p - 1]; bs += workB[p - 1]; as += workA[p - 1]; cnt++; }
        if (x < width - 1) { rs += workR[p + 1]; gs += workG[p + 1]; bs += workB[p + 1]; as += workA[p + 1]; cnt++; }
        if (y > 0) { rs += workR[p - width]; gs += workG[p - width]; bs += workB[p - width]; as += workA[p - width]; cnt++; }
        if (y < height - 1) { rs += workR[p + width]; gs += workG[p + width]; bs += workB[p + width]; as += workA[p + width]; cnt++; }
        if (cnt > 0) {
          workR[p] = rs / cnt;
          workG[p] = gs / cnt;
          workB[p] = bs / cnt;
          workA[p] = as / cnt;
        }
      }
    }
  }

  // Phase 3: Write back with subtle natural collar-matched micro-grain
  for (let y = minY; y <= maxY; y++) {
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      const p = row + x;
      if (!mask[p]) continue;
      const idx = p * 4;
      let grain = 0;
      if (textureSigma > 0.5) {
        const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        grain = (h - Math.floor(h) - 0.5) * 2 * textureSigma;
      }
      out[idx] = Math.max(0, Math.min(255, Math.round(workR[p] + grain)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round(workG[p] + grain)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round(workB[p] + grain)));
      out[idx + 3] = Math.max(0, Math.min(255, Math.round(workA[p])));
    }
  }

  return out;
}
