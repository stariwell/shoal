import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TRACE_OPTIONS,
  computePolygonArea,
  extractBinaryContours,
  fitBezierAnchors,
  generateVectorInkSplat,
  simplifyPolylineRDP,
  traceImageToVectors,
} from './vectorTrace.ts';

describe('Hyper-Detail Vector Tracing & Ink Splat Engine', () => {
  it('simplifies collinear points via Ramer-Douglas-Peucker while preserving sharp corners', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 5, y: 0.05 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
      { x: 0, y: 0 },
    ];
    const simplified = simplifyPolylineRDP(square, 0.5);
    assert.ok(simplified.length < square.length);
    assert.ok(simplified.length >= 4);
  });

  it('extracts closed contour polygons from a binary foreground mask via Marching Squares', () => {
    const w = 40;
    const h = 40;
    const mask = new Uint8Array(w * h);
    for (let y = 10; y < 30; y++) {
      for (let x = 10; x < 30; x++) {
        mask[y * w + x] = 1;
      }
    }
    const contours = extractBinaryContours(mask, w, h);
    assert.ok(contours.length >= 1, 'Expected at least 1 closed contour');
    const area = computePolygonArea(contours[0]);
    assert.ok(area > 250 && area < 450, `Expected square contour area near 400, got ${area}`);
  });

  it('fits Bezier anchors with handles on smooth curves and sharp corners on 90-degree vertices', () => {
    const sharpSquare = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    // Interior angle is 90 deg, which is sharper than 110 deg threshold -> crisp corners (no handles)
    const sharpAnchors = fitBezierAnchors(sharpSquare, 110, 60);
    assert.equal(sharpAnchors.length, 4);
    assert.equal(sharpAnchors[0].cp1x, undefined);
    assert.equal(sharpAnchors[0].cp2x, undefined);

    // Smooth octagon (135 deg interior angles > 110 deg threshold) -> gets Bezier handles
    const smoothOctagon = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI * 2) / 8;
      return { x: 50 + Math.cos(a) * 40, y: 50 + Math.sin(a) * 40 };
    });
    const smoothAnchors = fitBezierAnchors(smoothOctagon, 110, 60);
    assert.equal(smoothAnchors.length, 8);
    assert.notEqual(smoothAnchors[0].cp1x, undefined);
    assert.notEqual(smoothAnchors[0].cp2x, undefined);
  });

  it('traces a multi-color RGBA synthetic logo image into editable VectorShape paths', () => {
    const w = 64;
    const h = 64;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        // White background
        rgba[idx] = 255;
        rgba[idx + 1] = 255;
        rgba[idx + 2] = 255;
        rgba[idx + 3] = 255;

        // Blue circle on left
        if ((x - 22) ** 2 + (y - 32) ** 2 <= 12 ** 2) {
          rgba[idx] = 20;
          rgba[idx + 1] = 115;
          rgba[idx + 2] = 230;
        }
        // Coral square on right
        if (x >= 38 && x <= 54 && y >= 22 && y <= 42) {
          rgba[idx] = 239;
          rgba[idx + 1] = 68;
          rgba[idx + 2] = 68;
        }
      }
    }

    const res = traceImageToVectors(rgba, w, h, {
      ...DEFAULT_TRACE_OPTIONS,
      mode: 'color',
      colorCount: 4,
      ignoreWhiteBg: true,
      minAreaPx: 12,
    });

    assert.ok(res.shapes.length >= 2, `Expected >=2 traced vector shapes, got ${res.shapes.length}`);
    assert.ok(res.anchorCount >= 8);
    assert.ok(res.palette.length >= 2);
    assert.equal(res.shapes[0].kind, 'path');
    assert.equal(res.shapes[0].closed, true);
  });

  it('generates deterministic hyper-detailed vector ink splats with main blob + satellite droplets', () => {
    const splatA = generateVectorInkSplat(200, 200, 90, '#111111', 42);
    const splatB = generateVectorInkSplat(200, 200, 90, '#111111', 42);
    assert.ok(splatA.length >= 12, `Expected main splat + droplets, got ${splatA.length}`);
    assert.equal(splatA.length, splatB.length);
    assert.equal(splatA[0].kind, 'path');
    assert.ok((splatA[0].anchors?.length || 0) >= 24);
  });
});
