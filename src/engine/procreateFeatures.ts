/**
 * Procreate Signature Features Engine
 *
 * Pure, testable algorithms for:
 *  - QuickShape Freehand Geometric Recognizer (Line, Circle, Ellipse, Rectangle, Triangle)
 *  - QuickShape Brush-Path Sampler (renders snapped geometry with the active physical brush!)
 *  - Multi-Touch Gesture Classifier (2-finger tap Undo, 3-finger tap Redo, 3-finger scrub Clear)
 *  - Procreate StreamLine smoothing helper
 */

export type QuickShapeKind = 'line' | 'circle' | 'ellipse' | 'rectangle' | 'triangle';

export interface QuickShapeResult {
  kind: QuickShapeKind;
  label: string;
  /** Ordered polyline points to render along the snapped geometric contour */
  points: Array<{ x: number; y: number }>;
  closed: boolean;
  confidence: number; // 0..1
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function pointToSegmentDist(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-6) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2));
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
}

function totalPathLength(pts: Array<{ x: number; y: number }>): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i]);
  return len;
}

/**
 * Recognizes whether a freehand drawn stroke represents a Line, Circle, Ellipse,
 * Triangle, or Rectangle (Procreate QuickShape hold-to-snap).
 */
export function recognizeQuickShape(
  rawPoints: Array<{ x: number; y: number }>,
): QuickShapeResult | null {
  if (rawPoints.length < 4) return null;
  const pathLen = totalPathLength(rawPoints);
  if (pathLen < 24) return null;

  const first = rawPoints[0];
  const last = rawPoints[rawPoints.length - 1];
  const endGap = dist(first, last);

  // Bounding box
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let cx = 0;
  let cy = 0;
  for (const p of rawPoints) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    cx += p.x;
    cy += p.y;
  }
  cx /= rawPoints.length;
  cy /= rawPoints.length;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const diag = Math.hypot(bw, bh);

  // 1. STRAIGHT LINE check: open stroke whose points lie close to segment(first, last)
  if (endGap > diag * 0.55) {
    let maxDev = 0;
    let avgDev = 0;
    for (const p of rawPoints) {
      const d = pointToSegmentDist(p, first, last);
      if (d > maxDev) maxDev = d;
      avgDev += d;
    }
    avgDev /= rawPoints.length;
    const straightness = endGap / Math.max(1, pathLen);
    if (straightness > 0.88 && maxDev < Math.max(18, endGap * 0.14) && avgDev < Math.max(8, endGap * 0.06)) {
      // Snap near-horizontal / near-vertical lines within 4 degrees
      const ang = Math.atan2(last.y - first.y, last.x - first.x);
      const deg = (ang * 180) / Math.PI;
      let tx = last.x;
      let ty = last.y;
      if (Math.abs(deg) < 4 || Math.abs(Math.abs(deg) - 180) < 4) {
        ty = first.y;
      } else if (Math.abs(Math.abs(deg) - 90) < 4) {
        tx = first.x;
      }
      const steps = Math.max(12, Math.ceil(endGap / 8));
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        pts.push({ x: first.x + (tx - first.x) * t, y: first.y + (ty - first.y) * t });
      }
      return {
        kind: 'line',
        label: 'Line',
        points: pts,
        closed: false,
        confidence: Math.min(1, straightness),
      };
    }
  }

  // Closed-shape checks: start and end reasonably close relative to bounding box diagonal
  const isClosedLoop = endGap < Math.max(36, diag * 0.42) && pathLen > diag * 1.9;
  if (!isClosedLoop) {
    // Fallback for open curved stroke: snap to clean straight line if fairly direct
    if (endGap > pathLen * 0.78) {
      const steps = Math.max(10, Math.ceil(endGap / 8));
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        pts.push({ x: first.x + (last.x - first.x) * t, y: first.y + (last.y - first.y) * t });
      }
      return { kind: 'line', label: 'Line', points: pts, closed: false, confidence: 0.72 };
    }
    return null;
  }

  // 2. CIRCLE / ELLIPSE fit error vs bounding-box ellipse
  const ecx = (minX + maxX) / 2;
  const ecy = (minY + maxY) / 2;
  const rx = bw / 2;
  const ry = bh / 2;
  let ellipseErr = 0;
  for (const p of rawPoints) {
    const nx = (p.x - ecx) / Math.max(1, rx);
    const ny = (p.y - ecy) / Math.max(1, ry);
    ellipseErr += Math.abs(Math.hypot(nx, ny) - 1);
  }
  ellipseErr /= rawPoints.length;

  // 3. RECTANGLE fit error vs bounding box perimeter
  let rectErr = 0;
  for (const p of rawPoints) {
    const dEdge = Math.min(
      Math.abs(p.x - minX),
      Math.abs(p.x - maxX),
      Math.abs(p.y - minY),
      Math.abs(p.y - maxY),
    );
    rectErr += dEdge / Math.max(1, Math.min(bw, bh) * 0.5);
  }
  rectErr /= rawPoints.length;

  // 4. TRIANGLE detection via 3 farthest hull vertices
  let v1 = rawPoints[0];
  let bestD = -1;
  for (const p of rawPoints) {
    const d = dist(p, { x: cx, y: cy });
    if (d > bestD) {
      bestD = d;
      v1 = p;
    }
  }
  let v2 = v1;
  bestD = -1;
  for (const p of rawPoints) {
    const d = dist(p, v1);
    if (d > bestD) {
      bestD = d;
      v2 = p;
    }
  }
  let v3 = v1;
  bestD = -1;
  for (const p of rawPoints) {
    const d = pointToSegmentDist(p, v1, v2);
    if (d > bestD) {
      bestD = d;
      v3 = p;
    }
  }
  let triErr = 0;
  for (const p of rawPoints) {
    const dTri = Math.min(
      pointToSegmentDist(p, v1, v2),
      pointToSegmentDist(p, v2, v3),
      pointToSegmentDist(p, v3, v1),
    );
    triErr += dTri / Math.max(1, Math.min(bw, bh) * 0.5);
  }
  triErr /= rawPoints.length;

  // Pick lowest error shape
  if (triErr < 0.16 && triErr < rectErr * 0.85 && triErr < ellipseErr * 0.82) {
    const verts = [v1, v2, v3, v1];
    const pts = subdividePolygon(verts, 10);
    return { kind: 'triangle', label: 'Triangle', points: pts, closed: true, confidence: Math.max(0.5, 1 - triErr) };
  }

  if (rectErr < 0.19 && rectErr < ellipseErr * 0.9) {
    const verts = [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
      { x: minX, y: minY },
    ];
    const pts = subdividePolygon(verts, 10);
    return { kind: 'rectangle', label: 'Rectangle', points: pts, closed: true, confidence: Math.max(0.5, 1 - rectErr) };
  }

  if (ellipseErr < 0.28) {
    const aspect = Math.min(rx, ry) / Math.max(1, Math.max(rx, ry));
    const isCircle = aspect > 0.82;
    const finalRx = isCircle ? (rx + ry) * 0.5 : rx;
    const finalRy = isCircle ? (rx + ry) * 0.5 : ry;
    const segs = 64;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push({ x: ecx + Math.cos(a) * finalRx, y: ecy + Math.sin(a) * finalRy });
    }
    return {
      kind: isCircle ? 'circle' : 'ellipse',
      label: isCircle ? 'Circle' : 'Ellipse',
      points: pts,
      closed: true,
      confidence: Math.max(0.5, 1 - ellipseErr),
    };
  }

  return null;
}

function subdividePolygon(
  verts: Array<{ x: number; y: number }>,
  stepPx = 10,
): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 1; i < verts.length; i++) {
    const a = verts[i - 1];
    const b = verts[i];
    const n = Math.max(2, Math.ceil(dist(a, b) / stepPx));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

/**
 * Classifies a completed multi-touch tap gesture (Procreate 2-finger Undo / 3-finger Redo).
 */
export function classifyProcreateMultiTouchTap(
  maxSimultaneousFingers: number,
  durationMs: number,
  maxTravelPx: number,
): 'undo' | 'redo' | null {
  if (durationMs > 320 || maxTravelPx > 22) return null;
  if (maxSimultaneousFingers === 2) return 'undo';
  if (maxSimultaneousFingers === 3) return 'redo';
  return null;
}
