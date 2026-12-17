/**
 * Vector Boolean CSG Operations (Unite, Subtract, Intersect, Exclude)
 * & Text-on-a-Path Curve Sampling & Glyph Placement Engine
 * Pure zero-DOM math so both Compositor and node:test can execute it deterministically.
 */
import type { Point2D, TextLayerData, VectorAnchor, VectorBooleanOp, VectorShape } from '../types/editor';
import { evaluateCubicBezier } from './vector';

/**
 * Flattens any VectorShape into a closed polygon ring of 2D vertices.
 */
export function flattenVectorShapeToPolygon(shape: VectorShape, curveSteps = 20): Point2D[] {
  const pts: Point2D[] = [];
  if (shape.kind === 'rect') {
    const r = Math.max(0, Math.min(shape.cornerRadius || 0, Math.min(shape.width, shape.height) / 2));
    const { x, y, width: w, height: h } = shape;
    if (r < 0.5) {
      return [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
    }
    const corners = [
      { cx: x + w - r, cy: y + r, start: -Math.PI / 2, end: 0 },
      { cx: x + w - r, cy: y + h - r, start: 0, end: Math.PI / 2 },
      { cx: x + r, cy: y + h - r, start: Math.PI / 2, end: Math.PI },
      { cx: x + r, cy: y + r, start: Math.PI, end: Math.PI * 1.5 },
    ];
    for (const c of corners) {
      for (let i = 0; i <= 6; i++) {
        const a = c.start + ((c.end - c.start) * i) / 6;
        pts.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r });
      }
    }
    return pts;
  }

  if (shape.kind === 'ellipse') {
    const cx = shape.x + shape.width / 2;
    const cy = shape.y + shape.height / 2;
    const rx = Math.max(1, shape.width / 2);
    const ry = Math.max(1, shape.height / 2);
    const segs = Math.max(24, curveSteps * 2);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    }
    return pts;
  }

  if (shape.kind === 'polygon') {
    const cx = shape.x + shape.width / 2;
    const cy = shape.y + shape.height / 2;
    const rx = Math.max(1, shape.width / 2);
    const ry = Math.max(1, shape.height / 2);
    const sides = Math.max(3, Math.round(shape.sides || 5));
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    }
    return pts;
  }

  if (shape.kind === 'path' && shape.anchors && shape.anchors.length >= 2) {
    const anchors = shape.anchors;
    const count = shape.closed ? anchors.length : anchors.length - 1;
    for (let i = 0; i < count; i++) {
      const a = anchors[i];
      const b = anchors[(i + 1) % anchors.length];
      const p0 = { x: a.x, y: a.y };
      const p1 = { x: a.cp2x ?? a.x, y: a.cp2y ?? a.y };
      const p2 = { x: b.cp1x ?? b.x, y: b.cp1y ?? b.y };
      const p3 = { x: b.x, y: b.y };
      for (let s = 0; s < curveSteps; s++) {
        pts.push(evaluateCubicBezier(p0, p1, p2, p3, s / curveSteps));
      }
    }
    if (!shape.closed) {
      const last = anchors[anchors.length - 1];
      pts.push({ x: last.x, y: last.y });
    }
    return pts;
  }

  // Fallback line as thin rectangle
  return [
    { x: shape.x, y: shape.y },
    { x: shape.x + shape.width, y: shape.y + shape.height },
  ];
}

/**
 * Ray-casting point-in-polygon test.
 */
export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Computes signed area of a closed polygon (positive = CCW in standard math coords, negative = CW).
 */
export function polygonArea(poly: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

/**
 * High-precision raster-backed Marching-Squares Boolean CSG engine for arbitrary vector shapes
 * (rectangles, ellipses, stars, concave polygons, and cubic Bezier paths) supporting:
 * - unite (A ∪ B)
 * - subtract (A \ B)
 * - intersect (A ∩ B)
 * - exclude (A ⊕ B)
 * Always outputs clean simplified closed VectorShape contour(s) with smooth geometry.
 */
export function executeVectorBoolean(
  shapes: VectorShape[],
  op: VectorBooleanOp,
  resolution = 220,
): VectorShape[] {
  if (shapes.length < 2) return shapes;
  const polys = shapes.map((s) => flattenVectorShapeToPolygon(s, 22)).filter((p) => p.length >= 3);
  if (polys.length < 2) return shapes;

  // Compute combined bounding box with padding
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polys) {
    for (const pt of poly) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }
  const spanW = Math.max(1, maxX - minX);
  const spanH = Math.max(1, maxY - minY);
  const pad = Math.max(spanW, spanH) * 0.06;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;

  const fullW = maxX - minX;
  const fullH = maxY - minY;
  const scale = Math.min(resolution / fullW, resolution / fullH);
  const gw = Math.max(24, Math.min(resolution, Math.ceil(fullW * scale)));
  const gh = Math.max(24, Math.min(resolution, Math.ceil(fullH * scale)));

  // Evaluate boolean occupancy field on grid
  const grid = new Uint8Array(gw * gh);
  const basePoly = polys[0];
  const restPolys = polys.slice(1);

  for (let gy = 0; gy < gh; gy++) {
    const wy = minY + ((gy + 0.5) / gh) * fullH;
    for (let gx = 0; gx < gw; gx++) {
      const wx = minX + ((gx + 0.5) / gw) * fullW;
      const pt = { x: wx, y: wy };
      const inA = pointInPolygon(pt, basePoly);
      let inRestAny = false;
      let inRestAll = true;
      let hitCount = inA ? 1 : 0;

      for (const p of restPolys) {
        const hit = pointInPolygon(pt, p);
        if (hit) {
          inRestAny = true;
          hitCount++;
        } else {
          inRestAll = false;
        }
      }

      let filled = false;
      if (op === 'unite') filled = inA || inRestAny;
      else if (op === 'subtract') filled = inA && !inRestAny;
      else if (op === 'intersect') filled = inA && inRestAll;
      else if (op === 'exclude') filled = hitCount % 2 === 1;

      if (filled) grid[gy * gw + gx] = 1;
    }
  }

  // Extract boundary contours via Marching Squares
  const contours = extractGridContours(grid, gw, gh, minX, minY, fullW, fullH);
  if (contours.length === 0) return [];

  const template = shapes[0];
  const resultShapes: VectorShape[] = contours
    .map((ring) => simplifyRing(ring, Math.max(fullW, fullH) * 0.0055))
    .filter((ring) => ring.length >= 3 && Math.abs(polygonArea(ring)) > 4)
    .map((ring, idx) => {
      let bx1 = Infinity;
      let by1 = Infinity;
      let bx2 = -Infinity;
      let by2 = -Infinity;
      const anchors: VectorAnchor[] = ring.map((pt) => {
        if (pt.x < bx1) bx1 = pt.x;
        if (pt.y < by1) by1 = pt.y;
        if (pt.x > bx2) bx2 = pt.x;
        if (pt.y > by2) by2 = pt.y;
        return { x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 };
      });
      return {
        id: `bool-${op}-${Date.now()}-${idx}`,
        kind: 'path' as const,
        x: bx1,
        y: by1,
        width: Math.max(1, bx2 - bx1),
        height: Math.max(1, by2 - by1),
        fill: template.fill,
        fillEnabled: template.fillEnabled,
        stroke: template.stroke,
        strokeWidth: template.strokeWidth,
        cornerRadius: 0,
        sides: anchors.length,
        anchors,
        closed: true,
      };
    });

  return resultShapes;
}

function extractGridContours(
  grid: Uint8Array,
  gw: number,
  gh: number,
  minX: number,
  minY: number,
  fullW: number,
  fullH: number,
): Point2D[][] {
  type Seg = [string, string, Point2D, Point2D];
  const segments: Seg[] = [];

  const toWorld = (cx: number, cy: number): Point2D => ({
    x: minX + (cx / gw) * fullW,
    y: minY + (cy / gh) * fullH,
  });
  const key = (cx: number, cy: number) => `${Math.round(cx * 2)},${Math.round(cy * 2)}`;

  const sample = (x: number, y: number) => (x >= 0 && y >= 0 && x < gw && y < gh ? grid[y * gw + x] : 0);

  for (let y = -1; y < gh; y++) {
    for (let x = -1; x < gw; x++) {
      const tl = sample(x, y);
      const tr = sample(x + 1, y);
      const br = sample(x + 1, y + 1);
      const bl = sample(x, y + 1);
      const mask = (tl << 3) | (tr << 2) | (br << 1) | bl;
      if (mask === 0 || mask === 15) continue;

      const top: [number, number] = [x + 1, y + 0.5];
      const right: [number, number] = [x + 1.5, y + 1];
      const bottom: [number, number] = [x + 1, y + 1.5];
      const left: [number, number] = [x + 0.5, y + 1];

      const add = (a: [number, number], b: [number, number]) => {
        segments.push([key(a[0], a[1]), key(b[0], b[1]), toWorld(a[0], a[1]), toWorld(b[0], b[1])]);
      };

      switch (mask) {
        case 1: add(left, bottom); break;
        case 2: add(bottom, right); break;
        case 3: add(left, right); break;
        case 4: add(right, top); break;
        case 5: add(left, top); add(bottom, right); break;
        case 6: add(bottom, top); break;
        case 7: add(left, top); break;
        case 8: add(top, left); break;
        case 9: add(top, bottom); break;
        case 10: add(top, right); add(left, bottom); break;
        case 11: add(top, right); break;
        case 12: add(right, left); break;
        case 13: add(right, bottom); break;
        case 14: add(bottom, left); break;
      }
    }
  }

  // Chain segments into closed loops
  const adj = new Map<string, Array<{ toKey: string; pt: Point2D; used: boolean }>>();
  const startPts = new Map<string, Point2D>();
  for (const [kA, kB, pA, pB] of segments) {
    startPts.set(kA, pA);
    if (!adj.has(kA)) adj.set(kA, []);
    adj.get(kA)!.push({ toKey: kB, pt: pB, used: false });
  }

  const loops: Point2D[][] = [];
  for (const [startKey, edges] of adj.entries()) {
    for (const firstEdge of edges) {
      if (firstEdge.used) continue;
      firstEdge.used = true;
      const ring: Point2D[] = [startPts.get(startKey)!, firstEdge.pt];
      let curr = firstEdge.toKey;
      let guard = 0;
      while (curr !== startKey && guard < 10000) {
        guard++;
        const nextEdges = adj.get(curr);
        const edge = nextEdges?.find((e) => !e.used);
        if (!edge) break;
        edge.used = true;
        ring.push(edge.pt);
        curr = edge.toKey;
      }
      if (ring.length >= 4) loops.push(ring);
    }
  }
  return loops;
}

function simplifyRing(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length <= 4) return pts;
  const rdp = (list: Point2D[]): Point2D[] => {
    if (list.length <= 2) return list;
    const first = list[0];
    const last = list[list.length - 1];
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    const lenSq = dx * dx + dy * dy;
    let maxDist = 0;
    let idx = 0;
    for (let i = 1; i < list.length - 1; i++) {
      const p = list[i];
      let d: number;
      if (lenSq < 1e-8) {
        d = Math.hypot(p.x - first.x, p.y - first.y);
      } else {
        const t = Math.max(0, Math.min(1, ((p.x - first.x) * dx + (p.y - first.y) * dy) / lenSq));
        d = Math.hypot(p.x - (first.x + t * dx), p.y - (first.y + t * dy));
      }
      if (d > maxDist) {
        maxDist = d;
        idx = i;
      }
    }
    if (maxDist > epsilon) {
      const left = rdp(list.slice(0, idx + 1));
      const right = rdp(list.slice(idx));
      return [...left.slice(0, -1), ...right];
    }
    return [first, last];
  };
  const simplified = rdp(pts);
  // Drop duplicate closing point
  if (simplified.length > 2) {
    const a = simplified[0];
    const b = simplified[simplified.length - 1];
    if (Math.hypot(a.x - b.x, a.y - b.y) < epsilon) simplified.pop();
  }
  return simplified;
}

/* ============================================================================
 * TEXT-ON-A-PATH CURVE SAMPLING & GLYPH PLACEMENT ENGINE
 * ============================================================================ */

export interface PathSample {
  x: number;
  y: number;
  angleRad: number;
  distance: number;
}

export interface PlacedPathGlyph {
  char: string;
  x: number;
  y: number;
  angleRad: number;
}

/**
 * Generates an arc-length parameterized polyline for any TextPathMode
 * (circle, upper arc, lower arc, smooth S-wave, or a referenced VectorShape).
 */
export function buildTextPathSamples(
  td: TextLayerData,
  referenceShape?: VectorShape | null,
  steps = 160,
): PathSample[] {
  const mode = td.pathMode || 'none';
  if (mode === 'none') return [];

  const raw: Point2D[] = [];
  const radius = Math.max(40, Math.min(900, td.pathRadius ?? 220));
  const cx = td.x;
  const cy = td.y;

  if (mode === 'vector-layer' && referenceShape) {
    const poly = flattenVectorShapeToPolygon(referenceShape, 24);
    for (const pt of poly) raw.push(pt);
    if (referenceShape.closed && poly.length > 0) raw.push(poly[0]);
  } else if (mode === 'circle') {
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI + (i / steps) * Math.PI * 2;
      raw.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
    }
  } else if (mode === 'arc-up') {
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI + (i / steps) * Math.PI;
      raw.push({ x: cx + Math.cos(a) * radius, y: cy + radius + Math.sin(a) * radius });
    }
  } else if (mode === 'arc-down') {
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI - (i / steps) * Math.PI;
      raw.push({ x: cx + Math.cos(a) * radius, y: cy - radius + Math.sin(a) * radius });
    }
  } else if (mode === 'wave') {
    const span = radius * 3.2;
    const amp = radius * 0.32;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      raw.push({
        x: cx - span / 2 + t * span,
        y: cy + Math.sin(t * Math.PI * 2) * amp,
      });
    }
  }

  if (raw.length < 2) return [];
  if (td.pathFlip) raw.reverse();

  const samples: PathSample[] = [];
  let totalDist = 0;
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[Math.max(0, i - 1)];
    const curr = raw[i];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    if (i > 0) totalDist += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const angleRad = Math.atan2(next.y - prev.y, next.x - prev.x);
    samples.push({ x: curr.x, y: curr.y, angleRad, distance: totalDist });
  }
  return samples;
}

/**
 * Evaluates position & tangent angle at an exact arc-length distance along a sampled curve.
 */
export function sampleAtDistance(samples: PathSample[], dist: number, wrap = false): PathSample {
  const total = samples[samples.length - 1]?.distance || 1;
  let d = dist;
  if (wrap && total > 0) {
    d = ((d % total) + total) % total;
  } else {
    d = Math.max(0, Math.min(total, d));
  }

  // Binary search segment
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].distance <= d) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const segLen = Math.max(1e-6, b.distance - a.distance);
  const t = Math.max(0, Math.min(1, (d - a.distance) / segLen));

  // Shortest-angle interpolation
  let da = b.angleRad - a.angleRad;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angleRad: a.angleRad + da * t,
    distance: d,
  };
}

/**
 * Places each character along a sampled curve using exact glyph advances, alignment,
 * start offset (-100..100%), letter spacing, and perpendicular baseline shift.
 */
export function computeTextOnPathPlacements(
  text: string,
  glyphWidths: number[],
  td: TextLayerData,
  samples: PathSample[],
): PlacedPathGlyph[] {
  if (!text || samples.length < 2) return [];
  const totalPathLen = samples[samples.length - 1].distance;
  if (totalPathLen < 1) return [];

  const tracking = td.letterSpacing || 0;
  const totalTextWidth = glyphWidths.reduce((acc, w, idx) => acc + w + (idx < glyphWidths.length - 1 ? tracking : 0), 0);
  const offsetPx = ((td.pathOffset ?? 0) / 100) * totalPathLen * 0.5;
  const baselineShift = td.baselineShift ?? 0;

  let startDist = offsetPx;
  if (td.align === 'center') {
    startDist = (totalPathLen - totalTextWidth) * 0.5 + offsetPx;
  } else if (td.align === 'right') {
    startDist = totalPathLen - totalTextWidth + offsetPx;
  } else {
    startDist = Math.max(0, totalPathLen * 0.08 + offsetPx);
  }

  const wrap = td.pathMode === 'circle';
  const placed: PlacedPathGlyph[] = [];
  let cursor = startDist;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const w = glyphWidths[i] ?? td.fontSize * 0.5;
    const centerDist = cursor + w * 0.5;
    const s = sampleAtDistance(samples, centerDist, wrap);
    const nx = -Math.sin(s.angleRad);
    const ny = Math.cos(s.angleRad);
    placed.push({
      char: ch,
      x: s.x + nx * baselineShift,
      y: s.y + ny * baselineShift,
      angleRad: s.angleRad,
    });
    cursor += w + tracking;
  }
  return placed;
}
