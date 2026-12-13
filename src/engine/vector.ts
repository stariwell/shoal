import type { VectorAnchor, VectorShape } from '../types/editor';

export interface Point2D {
  x: number;
  y: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Evaluates a cubic Bezier curve at parameter t in [0, 1].
 */
export function evaluateCubicBezier(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number,
): Point2D {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

/**
 * Samples a Bezier vector path into discrete polyline points for bounds/hit-testing.
 */
export function sampleVectorPath(anchors: VectorAnchor[], closed = false, stepsPerSeg = 16): Point2D[] {
  if (anchors.length === 0) return [];
  if (anchors.length === 1) return [{ x: anchors[0].x, y: anchors[0].y }];

  const pts: Point2D[] = [];
  const segCount = closed ? anchors.length : anchors.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = anchors[i];
    const b = anchors[(i + 1) % anchors.length];
    const p0 = { x: a.x, y: a.y };
    const p1 = { x: a.cp2x ?? a.x, y: a.cp2y ?? a.y };
    const p2 = { x: b.cp1x ?? b.x, y: b.cp1y ?? b.y };
    const p3 = { x: b.x, y: b.y };
    for (let s = 0; s <= stepsPerSeg; s++) {
      if (i > 0 && s === 0) continue;
      pts.push(evaluateCubicBezier(p0, p1, p2, p3, s / stepsPerSeg));
    }
  }
  return pts;
}

export function computeShapeBounds(shape: VectorShape): BoundingBox {
  if (shape.kind === 'path' && shape.anchors && shape.anchors.length > 0) {
    const pts = sampleVectorPath(shape.anchors, shape.closed);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pt of pts) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
    return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  }
  return {
    x: Math.min(shape.x, shape.x + shape.width),
    y: Math.min(shape.y, shape.y + shape.height),
    width: Math.abs(shape.width),
    height: Math.abs(shape.height),
  };
}

export function hitTestVectorShape(shape: VectorShape, px: number, py: number, tolerance = 6): boolean {
  const b = computeShapeBounds(shape);
  return (
    px >= b.x - tolerance &&
    px <= b.x + b.width + tolerance &&
    py >= b.y - tolerance &&
    py <= b.y + b.height + tolerance
  );
}

export function renderVectorShapeToContext(ctx: CanvasRenderingContext2D, shape: VectorShape): void {
  ctx.save();
  ctx.beginPath();

  if (shape.kind === 'rect') {
    const x = Math.min(shape.x, shape.x + shape.width);
    const y = Math.min(shape.y, shape.y + shape.height);
    const w = Math.abs(shape.width);
    const h = Math.abs(shape.height);
    const r = Math.min(shape.cornerRadius || 0, w / 2, h / 2);
    if (r > 0) {
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
  } else if (shape.kind === 'ellipse') {
    const cx = shape.x + shape.width / 2;
    const cy = shape.y + shape.height / 2;
    const rx = Math.abs(shape.width) / 2;
    const ry = Math.abs(shape.height) / 2;
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
  } else if (shape.kind === 'line') {
    ctx.moveTo(shape.x, shape.y);
    ctx.lineTo(shape.x + shape.width, shape.y + shape.height);
  } else if (shape.kind === 'polygon') {
    const sides = Math.max(3, Math.min(24, shape.sides || 6));
    const cx = shape.x + shape.width / 2;
    const cy = shape.y + shape.height / 2;
    const rx = Math.abs(shape.width) / 2;
    const ry = Math.abs(shape.height) / 2;
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides - Math.PI / 2;
      const vx = cx + Math.cos(a) * rx;
      const vy = cy + Math.sin(a) * ry;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
  } else if (shape.kind === 'path' && shape.anchors && shape.anchors.length > 0) {
    const first = shape.anchors[0];
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < shape.anchors.length; i++) {
      const prev = shape.anchors[i - 1];
      const curr = shape.anchors[i];
      ctx.bezierCurveTo(
        prev.cp2x ?? prev.x,
        prev.cp2y ?? prev.y,
        curr.cp1x ?? curr.x,
        curr.cp1y ?? curr.y,
        curr.x,
        curr.y,
      );
    }
    if (shape.closed && shape.anchors.length > 2) {
      const last = shape.anchors[shape.anchors.length - 1];
      ctx.bezierCurveTo(
        last.cp2x ?? last.x,
        last.cp2y ?? last.y,
        first.cp1x ?? first.x,
        first.cp1y ?? first.y,
        first.x,
        first.y,
      );
      ctx.closePath();
    }
  }

  if (shape.fillEnabled && shape.kind !== 'line') {
    ctx.fillStyle = shape.fill;
    ctx.fill();
  }
  if (shape.strokeWidth > 0) {
    ctx.strokeStyle = shape.stroke;
    ctx.lineWidth = shape.strokeWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

export function vectorShapesToSvg(shapes: VectorShape[], width: number, height: number): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const elements = shapes.map((s) => {
    const fill = s.fillEnabled && s.kind !== 'line' ? esc(s.fill) : 'none';
    const stroke = s.strokeWidth > 0 ? esc(s.stroke) : 'none';
    if (s.kind === 'rect') {
      const x = Math.min(s.x, s.x + s.width);
      const y = Math.min(s.y, s.y + s.height);
      return `<rect x="${x}" y="${y}" width="${Math.abs(s.width)}" height="${Math.abs(s.height)}" rx="${s.cornerRadius || 0}" fill="${fill}" stroke="${stroke}" stroke-width="${s.strokeWidth}" />`;
    }
    if (s.kind === 'ellipse') {
      return `<ellipse cx="${s.x + s.width / 2}" cy="${s.y + s.height / 2}" rx="${Math.abs(s.width) / 2}" ry="${Math.abs(s.height) / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${s.strokeWidth}" />`;
    }
    if (s.kind === 'line') {
      return `<line x1="${s.x}" y1="${s.y}" x2="${s.x + s.width}" y2="${s.y + s.height}" stroke="${stroke}" stroke-width="${s.strokeWidth}" stroke-linecap="round" />`;
    }
    if (s.kind === 'path' && s.anchors && s.anchors.length > 1) {
      const first = s.anchors[0];
      let d = `M ${first.x} ${first.y}`;
      for (let i = 1; i < s.anchors.length; i++) {
        const p = s.anchors[i - 1];
        const c = s.anchors[i];
        d += ` C ${p.cp2x ?? p.x} ${p.cp2y ?? p.y}, ${c.cp1x ?? c.x} ${c.cp1y ?? c.y}, ${c.x} ${c.y}`;
      }
      if (s.closed) d += ' Z';
      return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${s.strokeWidth}" stroke-linejoin="round" stroke-linecap="round" />`;
    }
    return '';
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${elements.join('')}</svg>`;
}

/**
 * Pure iterative scanline flood fill (Paint Bucket & Magic Wand foundation).
 */
export function floodFillPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillColor: { r: number; g: number; b: number; a: number },
  tolerance = 32,
): { filledCount: number; bounds: BoundingBox } {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) {
    return { filledCount: 0, bounds: { x: 0, y: 0, width: 0, height: 0 } };
  }
  const startIdx = (sy * width + sx) * 4;
  const sr = data[startIdx];
  const sg = data[startIdx + 1];
  const sb = data[startIdx + 2];
  const sa = data[startIdx + 3];

  if (
    Math.abs(sr - fillColor.r) <= 1 &&
    Math.abs(sg - fillColor.g) <= 1 &&
    Math.abs(sb - fillColor.b) <= 1 &&
    Math.abs(sa - fillColor.a) <= 1
  ) {
    return { filledCount: 0, bounds: { x: sx, y: sy, width: 0, height: 0 } };
  }

  const visited = new Uint8Array(width * height);
  const stack: number[] = [sx, sy];
  let filledCount = 0;
  let minX = sx, maxX = sx, minY = sy, maxY = sy;

  const matches = (idx: number) =>
    Math.abs(data[idx] - sr) <= tolerance &&
    Math.abs(data[idx + 1] - sg) <= tolerance &&
    Math.abs(data[idx + 2] - sb) <= tolerance &&
    Math.abs(data[idx + 3] - sa) <= tolerance;

  while (stack.length > 0) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    const pos = y * width + x;
    if (visited[pos]) continue;
    const idx = pos * 4;
    if (!matches(idx)) continue;

    visited[pos] = 1;
    data[idx] = fillColor.r;
    data[idx + 1] = fillColor.g;
    data[idx + 2] = fillColor.b;
    data[idx + 3] = fillColor.a;
    filledCount++;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    if (x > 0 && !visited[pos - 1]) stack.push(x - 1, y);
    if (x < width - 1 && !visited[pos + 1]) stack.push(x + 1, y);
    if (y > 0 && !visited[pos - width]) stack.push(x, y - 1);
    if (y < height - 1 && !visited[pos + width]) stack.push(x, y + 1);
  }

  return {
    filledCount,
    bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}
