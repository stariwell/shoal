import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeBmp,
  decodeBmp,
  encodeTga,
  decodeTga,
  encodeTiff,
  decodeTiff,
  encodeIcoFromPng,
  encodePdfFromJpeg,
  parseSvgToVectorShapes,
  serializeShoalArchive,
  parseShoalArchive,
  EXPORT_FORMAT_META,
} from './formats';
import {
  DEFAULT_WORKSPACE_LAYOUT,
  WORKSPACE_PRESETS,
  getPresetLayout,
  resetWorkspaceLayout,
  reorderDockSection,
  moveDockSection,
  toggleSectionCollapsed,
  toggleSectionHidden,
  swapWorkspaceSides,
  sanitizeWorkspaceLayout,
} from './workspaceLayout';
import { computeColorHarmonies, hexToRgb, rgbToHsl } from './color';
import { resolveDropZoneFromGeometry, resolveDroppedFileAction } from './layerImport';
import type { SerializedProject } from '../types/editor';

function makeSamplePixels(width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      out[idx] = (x * 61 + y * 17) & 255;
      out[idx + 1] = (y * 73 + 40) & 255;
      out[idx + 2] = ((x + y) * 37 + 12) & 255;
      out[idx + 3] = x === 0 && y === 0 ? 128 : 255;
    }
  }
  return out;
}

test('BMP encode and decode round-trips RGBA pixels losslessly', () => {
  const width = 4;
  const height = 3;
  const pixels = makeSamplePixels(width, height);
  const encoded = encodeBmp(pixels, width, height);
  assert.equal(encoded[0], 0x42);
  assert.equal(encoded[1], 0x4d);

  const decoded = decodeBmp(encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer);
  assert.ok(decoded, 'decodeBmp returned null');
  assert.equal(decoded.width, width);
  assert.equal(decoded.height, height);
  assert.deepEqual(Array.from(decoded.data), Array.from(pixels));
});

test('TGA encode and decode round-trips 32-bit RGBA pixels losslessly', () => {
  const width = 5;
  const height = 4;
  const pixels = makeSamplePixels(width, height);
  const encoded = encodeTga(pixels, width, height);
  assert.equal(encoded[2], 2);

  const decoded = decodeTga(encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer);
  assert.ok(decoded, 'decodeTga returned null');
  assert.equal(decoded.width, width);
  assert.equal(decoded.height, height);
  assert.deepEqual(Array.from(decoded.data), Array.from(pixels));
});

test('TIFF encode and decode round-trips 32-bit uncompressed RGBA pixels losslessly', () => {
  const width = 6;
  const height = 4;
  const pixels = makeSamplePixels(width, height);
  const encoded = encodeTiff(pixels, width, height, 300);
  assert.equal(encoded[0], 0x49);
  assert.equal(encoded[1], 0x49);

  const decoded = decodeTiff(encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer);
  assert.ok(decoded, 'decodeTiff returned null');
  assert.equal(decoded.width, width);
  assert.equal(decoded.height, height);
  assert.deepEqual(Array.from(decoded.data), Array.from(pixels));
});

test('ICO encoder wraps PNG bytes with valid ICONDIR and ICONDIRENTRY headers', () => {
  const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  const ico = encodeIcoFromPng(fakePng, 64, 64);
  const dv = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);

  assert.equal(dv.getUint16(0, true), 0); // reserved
  assert.equal(dv.getUint16(2, true), 1); // type ICO
  assert.equal(dv.getUint16(4, true), 1); // count 1
  assert.equal(ico[6], 64); // width
  assert.equal(ico[7], 64); // height
  assert.equal(dv.getUint32(14, true), fakePng.length); // payload length
  assert.equal(dv.getUint32(18, true), 22); // payload offset
  assert.deepEqual(Array.from(ico.slice(22)), Array.from(fakePng));

  // 256px encodes as 0 per ICO spec
  const ico256 = encodeIcoFromPng(fakePng, 256, 256);
  assert.equal(ico256[6], 0);
  assert.equal(ico256[7], 0);
});

test('PDF encoder emits valid PDF 1.4 structure with DCTDecode XObject and DPI MediaBox', () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const pdf = encodePdfFromJpeg(fakeJpeg, 600, 300, 300);
  const text = new TextDecoder('latin1').decode(pdf);

  assert.ok(text.startsWith('%PDF-1.4\n'), 'Missing PDF 1.4 header');
  assert.ok(text.includes('/MediaBox [0 0 144 72]'), 'Expected 600x300 @ 300 DPI = 144x72 pt MediaBox');
  assert.ok(text.includes('/Filter /DCTDecode'), 'Missing JPEG DCTDecode filter');
  assert.ok(text.includes('xref\n'), 'Missing xref table');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'Missing %%EOF trailer');
});

test('SVG parser extracts editable vector primitives with viewBox scaling', () => {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect x="10" y="20" width="30" height="40" rx="5" fill="#ff0000" stroke="#000000" stroke-width="2" />
      <circle cx="50" cy="50" r="15" fill="#00ff00" />
      <line x1="0" y1="0" x2="100" y2="50" stroke="#0000ff" stroke-width="3" />
      <polygon points="10,10 50,10 30,40" fill="#ffff00" />
    </svg>
  `;
  const shapes = parseSvgToVectorShapes(svg, 200, 200);
  assert.equal(shapes.length, 4);
  assert.equal(shapes[0].kind, 'rect');
  assert.equal(shapes[0].x, 20);
  assert.equal(shapes[0].y, 40);
  assert.equal(shapes[0].width, 60);
  assert.equal(shapes[0].cornerRadius, 10);

  assert.equal(shapes[1].kind, 'ellipse');
  assert.equal(shapes[1].width, 60);
  assert.equal(shapes[1].height, 60);

  assert.equal(shapes[2].kind, 'line');
  assert.equal(shapes[2].fillEnabled, false);

  assert.equal(shapes[3].kind, 'path');
  assert.equal(shapes[3].closed, true);
  assert.equal(shapes[3].anchors?.length, 3);
});

test('SHOAL archive serialization round-trips project metadata and rejects invalid JSON', () => {
  const project: SerializedProject = {
    id: 'proj-1',
    name: 'Test Shoal Artwork',
    width: 1280,
    height: 720,
    dpi: 300,
    colorMode: 'RGB',
    bitDepth: 8,
    activeLayerId: 'layer-1',
    updatedAt: '2026-01-01T00:00:00.000Z',
    layers: [
      {
        id: 'layer-1',
        name: 'Paint Layer',
        type: 'raster',
        visible: true,
        locked: false,
        alphaLock: true,
        clippingMask: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: 1280,
        height: 720,
        dataUrl: '',
        maskEnabled: false,
        effects: {
          dropShadow: { enabled: false, color: '#000000', blur: 8, offsetX: 4, offsetY: 4, opacity: 50 },
          stroke: { enabled: false, color: '#ffffff', width: 2 },
          outerGlow: { enabled: false, color: '#31a8ff', blur: 12, opacity: 65 },
        },
      },
    ],
  };

  const json = serializeShoalArchive(project);
  const restored = parseShoalArchive(json);
  assert.ok(restored);
  assert.equal(restored.name, 'Test Shoal Artwork');
  assert.equal(restored.width, 1280);
  assert.equal(restored.layers[0].alphaLock, true);

  assert.equal(parseShoalArchive('not valid json'), null);
  assert.equal(parseShoalArchive(JSON.stringify({ width: 100, height: 100, layers: [] })), null);
  assert.equal(EXPORT_FORMAT_META.length, 18);
});

test('Workspace layout engine supports drag reorder, arrow move, side swap, hide, sanitize & reset', () => {
  assert.equal(WORKSPACE_PRESETS.length, 6);

  const reordered = reorderDockSection(
    ['navigator-color', 'inspector-brush', 'layers-history'],
    'layers-history',
    'navigator-color',
  );
  assert.deepEqual(reordered, ['layers-history', 'navigator-color', 'inspector-brush']);

  const movedDown = moveDockSection(reordered, 'layers-history', 'down');
  assert.deepEqual(movedDown, ['navigator-color', 'layers-history', 'inspector-brush']);

  const swapped = swapWorkspaceSides(DEFAULT_WORKSPACE_LAYOUT);
  assert.equal(swapped.toolbarSide, 'right');
  assert.equal(swapped.inspectorSide, 'left');

  assert.equal(swapped.collapsedSections['inspector-brush'], true);
  const expanded = toggleSectionCollapsed(swapped, 'inspector-brush');
  assert.equal(expanded.collapsedSections['inspector-brush'], false);
  const collapsed = toggleSectionCollapsed(expanded, 'inspector-brush');
  assert.equal(collapsed.collapsedSections['inspector-brush'], true);

  const hidden = toggleSectionHidden(collapsed, 'navigator-color');
  assert.deepEqual(hidden.hiddenSections, ['navigator-color']);

  const minimal = getPresetLayout('minimal');
  assert.equal(minimal.showOptionsBar, false);

  const sanitized = sanitizeWorkspaceLayout({
    presetId: 'unknown',
    dockOrder: ['layers-history', 'invalid-id', 'layers-history'],
    toolbarSide: 'right',
  });
  assert.equal(sanitized.presetId, 'shoal-modern');
  assert.equal(sanitized.toolbarSide, 'right');
  assert.deepEqual(sanitized.dockOrder, ['layers-history', 'navigator-color', 'inspector-brush']);

  const reset = resetWorkspaceLayout();
  assert.equal(reset.toolbarSide, 'left');
  assert.equal(reset.inspectorSide, 'right');
  assert.deepEqual(reset.hiddenSections, []);
});

test('Color harmony generator produces accurate complementary, analogous, triadic & value ramps', () => {
  const harmonies = computeColorHarmonies('#ff0000');
  assert.equal(harmonies.complementary.length, 2);
  assert.equal(harmonies.analogous.length, 5);
  assert.equal(harmonies.triadic.length, 3);
  assert.equal(harmonies.splitComplementary.length, 3);
  assert.equal(harmonies.valueRamp.length, 5);

  // Complementary of pure red (H=0) should be pure cyan (H=180)
  const compRgb = hexToRgb(harmonies.complementary[1]);
  const compHsl = rgbToHsl(compRgb.r, compRgb.g, compRgb.b);
  assert.equal(compHsl.h, 180);
});

test('resolveDropZoneFromGeometry routes empty workspace drops to new tabs and inside-artboard drops to layer placement', () => {
  const artboardRect = { left: 200, top: 120, right: 800, bottom: 620, width: 600, height: 500 };

  assert.equal(
    resolveDropZoneFromGeometry({
      hasActiveDocument: false,
      clientX: 400,
      clientY: 300,
      artboardRect: null,
    }),
    'open-document',
  );

  assert.equal(
    resolveDropZoneFromGeometry({
      hasActiveDocument: true,
      clientX: 400,
      clientY: 300,
      artboardRect,
      onTabStrip: true,
    }),
    'open-document',
  );

  assert.equal(
    resolveDropZoneFromGeometry({
      hasActiveDocument: true,
      clientX: 400,
      clientY: 300,
      artboardRect,
      altKey: true,
    }),
    'open-document',
  );

  // Outside left, right, top, bottom blank empty space around the artboard
  assert.equal(
    resolveDropZoneFromGeometry({
      hasActiveDocument: true,
      clientX: 100,
      clientY: 300,
      artboardRect,
    }),
    'open-document',
  );
  assert.equal(
    resolveDropZoneFromGeometry({
      hasActiveDocument: true,
      clientX: 900,
      clientY: 300,
      artboardRect,
    }),
    'open-document',
  );
  assert.equal(
    resolveDropZoneFromGeometry({
      hasActiveDocument: true,
      clientX: 400,
      clientY: 80,
      artboardRect,
    }),
    'open-document',
  );
  assert.equal(
    resolveDropZoneFromGeometry({
      hasActiveDocument: true,
      clientX: 400,
      clientY: 700,
      artboardRect,
    }),
    'open-document',
  );

  // Inside active document artboard places as layer
  assert.equal(
    resolveDropZoneFromGeometry({
      hasActiveDocument: true,
      clientX: 500,
      clientY: 350,
      artboardRect,
    }),
    'place-layer',
  );

  assert.equal(resolveDroppedFileAction('photo.png', 'open-document', 'place-layer'), 'open-document');
  assert.equal(resolveDroppedFileAction('vector.svg', 'open-document', 'place-layer'), 'open-document');
  assert.equal(resolveDroppedFileAction('photo.png', 'place-layer', 'open-document'), 'place-layer');
  assert.equal(resolveDroppedFileAction('set.abr', 'place-layer', 'place-layer'), 'import-brushes');
});
