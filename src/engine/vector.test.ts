import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShapeBounds,
  evaluateCubicBezier,
  floodFillPixels,
  hitTestVectorShape,
  sampleVectorPath,
  vectorShapesToSvg,
} from './vector';
import type { VectorShape } from '../types/editor';

test('cubic Bezier evaluation hits endpoints and smooth midpoint', () => {
  const p0 = { x: 0, y: 0 };
  const p1 = { x: 0, y: 100 };
  const p2 = { x: 100, y: 100 };
  const p3 = { x: 100, y: 0 };

  assert.deepEqual(evaluateCubicBezier(p0, p1, p2, p3, 0), p0);
  assert.deepEqual(evaluateCubicBezier(p0, p1, p2, p3, 1), p3);
  const mid = evaluateCubicBezier(p0, p1, p2, p3, 0.5);
  assert.equal(mid.x, 50);
  assert.equal(mid.y, 75);
});

test('vector path bounds, hit testing, and SVG serialization work safely', () => {
  const pathShape: VectorShape = {
    id: 'p1',
    kind: 'path',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    fill: '#31a8ff',
    fillEnabled: true,
    stroke: '#ffffff',
    strokeWidth: 2,
    cornerRadius: 0,
    sides: 0,
    anchors: [
      { x: 10, y: 20, cp2x: 40, cp2y: 20 },
      { x: 90, y: 80, cp1x: 60, cp1y: 80 },
    ],
    closed: false,
  };

  const pts = sampleVectorPath(pathShape.anchors!, false, 10);
  assert.equal(pts.length, 11);

  const bounds = computeShapeBounds(pathShape);
  assert.equal(bounds.x, 10);
  assert.equal(bounds.y, 20);
  assert.equal(bounds.width, 80);
  assert.equal(bounds.height, 60);

  assert.equal(hitTestVectorShape(pathShape, 50, 50), true);
  assert.equal(hitTestVectorShape(pathShape, 200, 200), false);

  const svg = vectorShapesToSvg([pathShape], 400, 300);
  assert.ok(svg.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('<path d="M 10 20 C 40 20, 60 80, 90 80"'));
});

test('scanline flood fill respects color tolerance boundaries', () => {
  // 4x4 grid: left 2 columns black, right 2 columns white
  const w = 4, h = 4;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const v = x < 2 ? 0 : 255;
      data[idx] = v; data[idx + 1] = v; data[idx + 2] = v; data[idx + 3] = 255;
    }
  }

  const res = floodFillPixels(data, w, h, 0, 0, { r: 255, g: 0, b: 0, a: 255 }, 10);
  assert.equal(res.filledCount, 8);
  assert.equal(res.bounds.width, 2);
  assert.equal(res.bounds.height, 4);
  // Right side remains white
  assert.equal(data[(0 * w + 2) * 4], 255);
  assert.equal(data[(0 * w + 2) * 4 + 1], 255);
});
