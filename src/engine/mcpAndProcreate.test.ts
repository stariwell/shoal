import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MCP_USER_CONFIG,
  MCP_PROTOCOL_VERSION,
  MCP_STUDIO_TOOLS,
  buildMcpClientConfigJson,
  checkMcpToolPermission,
} from './mcpProtocol';
import { BRUSH_PRESETS, createDefaultBrushSettings } from './brush';
import { applyBloomGlow, applyGlitchFilter } from './studioSuiteUltra20';
import { applyChromaticAberration, applyHalftone } from './filters';

test('MCP protocol defaults to OFF and enforces strict owner-only isolation & granular permissions', () => {
  assert.equal(MCP_PROTOCOL_VERSION, '2025-03-26');
  assert.equal(DEFAULT_MCP_USER_CONFIG.enabled, false);
  assert.equal(DEFAULT_MCP_USER_CONFIG.ownerOnlyIsolation, true);
  assert.equal(MCP_STUDIO_TOOLS.length, 14);

  // Every tool must have a valid JSON Schema object definition
  const names = new Set<string>();
  for (const tool of MCP_STUDIO_TOOLS) {
    assert.ok(tool.name.length > 0);
    assert.ok(!names.has(tool.name), `Duplicate MCP tool name: ${tool.name}`);
    names.add(tool.name);
    assert.equal(tool.inputSchema.type, 'object');
  }

  // Disabled config blocks every tool
  for (const tool of MCP_STUDIO_TOOLS) {
    const res = checkMcpToolPermission(tool.name, DEFAULT_MCP_USER_CONFIG);
    assert.equal(res.allowed, false);
  }

  // Enabled config respects individual category toggles
  const readOnlyConfig = {
    ...DEFAULT_MCP_USER_CONFIG,
    enabled: true,
    allowVirtualCursor: false,
    allowCanvasMutations: false,
    allowLayerManagement: false,
    allowFilterTools: false,
  };
  assert.equal(checkMcpToolPermission('get_canvas_state', readOnlyConfig).allowed, true);
  assert.equal(checkMcpToolPermission('capture_canvas_png', readOnlyConfig).allowed, true);
  assert.equal(checkMcpToolPermission('cursor_move', readOnlyConfig).allowed, false);
  assert.equal(checkMcpToolPermission('draw_stroke', readOnlyConfig).allowed, false);
  assert.equal(checkMcpToolPermission('manage_layer', readOnlyConfig).allowed, false);
  assert.equal(checkMcpToolPermission('apply_adjustment', readOnlyConfig).allowed, false);

  // Client config snippet formats valid JSON with Bearer auth header
  const jsonText = buildMcpClientConfigJson(
    'http://localhost:3000/api/mcp/mcp_demo123',
    'tok_secret_value',
    'Shoal Studio MCP',
  );
  const parsed = JSON.parse(jsonText) as {
    mcpServers: Record<string, { url: string; headers: { Authorization: string } }>;
  };
  const entry = parsed.mcpServers['shoal-studio-mcp'];
  assert.ok(entry);
  assert.equal(entry.url, 'http://localhost:3000/api/mcp/mcp_demo123');
  assert.equal(entry.headers.Authorization, 'Bearer tok_secret_value');
});

test('Procreate brush library includes signature Procreate brushes and StreamLine / Motion Filtering defaults', () => {
  const defaults = createDefaultBrushSettings();
  assert.equal(defaults.streamline, 0);
  assert.equal(defaults.motionFiltering, 0);

  const expectedProcreateIds = [
    'procreate-derwent',
    'procreate-narinder',
    'procreate-studio-pen',
    'procreate-mercury',
    'procreate-gesinski-ink',
    'procreate-tinderbox',
    'procreate-script',
    'procreate-chalk-calligraphy',
    'procreate-streaking',
    'procreate-turpentine',
    'procreate-salamanca',
    'procreate-hartz',
    'procreate-wet-acrylic',
    'procreate-soft-airbrush',
    'procreate-medium-airbrush',
    'procreate-hard-airbrush',
    'procreate-charcoal-block',
    'procreate-vine-charcoal',
    'procreate-water-wash',
    'procreate-lightpen',
    'procreate-bokeh-lights',
    'procreate-glimmer',
    'procreate-nebula',
    'procreate-noise-brush',
    'procreate-reed',
  ];

  const byId = new Map(BRUSH_PRESETS.map((p) => [p.id, p]));
  for (const id of expectedProcreateIds) {
    const preset = byId.get(id);
    assert.ok(preset, `Missing expected Procreate brush preset: ${id}`);
    assert.ok(preset.name.length > 0);
    assert.ok(preset.category.length > 0);
  }
});

test('Procreate Adjustments (Bloom, Glitch, Halftone, Chromatic Aberration) process pixel buffers cleanly', () => {
  const w = 16;
  const h = 16;
  const makePattern = () => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const bright = x >= 5 && x <= 10 && y >= 5 && y <= 10;
        data[idx] = bright ? 255 : 24;
        data[idx + 1] = bright ? 210 : 30;
        data[idx + 2] = bright ? 60 : 52;
        data[idx + 3] = 255;
      }
    }
    return data;
  };

  const bloomOut = applyBloomGlow(makePattern(), w, h, { threshold: 50, radius: 4, intensity: 140 });
  assert.equal(bloomOut.length, w * h * 4);
  // Bloom should brighten neighboring pixels around the bright center box
  const haloIdx = (4 * w + 7) * 4;
  assert.ok(bloomOut[haloIdx] > 24, 'Bloom glow should illuminate adjacent dark pixels');

  const glitchOut = applyGlitchFilter(makePattern(), w, h, { rgbShift: 4, sliceAmount: 60, scanlines: 30 });
  assert.equal(glitchOut.length, w * h * 4);

  const halftoneOut = applyHalftone(makePattern(), w, h, 4);
  assert.equal(halftoneOut.length, w * h * 4);

  const caOut = applyChromaticAberration(makePattern(), w, h, 2);
  assert.equal(caOut.length, w * h * 4);
});
