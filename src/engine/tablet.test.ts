import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TABLET_SETTINGS,
  applyPressureCurve,
  computeStylusDynamics,
  isStylusEraserEnd,
  shouldRejectPalm,
} from './tablet.ts';
import type { BrushSettings } from '../types/editor.ts';

const BASE_BRUSH: BrushSettings = {
  size: 40,
  hardness: 50,
  opacity: 100,
  flow: 100,
  spacing: 15,
  smoothing: 20,
  angle: 0,
  roundness: 100,
  scatter: 0,
  sizeJitter: 0,
  opacityJitter: 0,
  tipShape: 'soft',
};

describe('Drawing Tablet & Stylus Engine', () => {
  it('applies soft, linear, and firm pressure curves monotonically', () => {
    const soft = applyPressureCurve(0.5, 'soft');
    const linear = applyPressureCurve(0.5, 'linear');
    const firm = applyPressureCurve(0.5, 'firm');
    assert.ok(soft > linear, `Expected soft (${soft}) > linear (${linear})`);
    assert.ok(linear > firm, `Expected linear (${linear}) > firm (${firm})`);
    assert.equal(applyPressureCurve(0, 'linear'), 0);
    assert.equal(applyPressureCurve(1, 'firm'), 1);
  });

  it('rejects touch palm input when palmRejection is enabled and allows pen/mouse', () => {
    assert.equal(shouldRejectPalm('touch', { ...DEFAULT_TABLET_SETTINGS, palmRejection: true }), true);
    assert.equal(shouldRejectPalm('pen', { ...DEFAULT_TABLET_SETTINGS, palmRejection: true }), false);
    assert.equal(shouldRejectPalm('mouse', { ...DEFAULT_TABLET_SETTINGS, palmRejection: true }), false);
    assert.equal(shouldRejectPalm('touch', { ...DEFAULT_TABLET_SETTINGS, palmRejection: false }), false);
  });

  it('detects inverted stylus eraser end via button 5 or buttons bitmask 32', () => {
    assert.equal(isStylusEraserEnd({ pointerType: 'pen', button: 5, buttons: 0 }), true);
    assert.equal(isStylusEraserEnd({ pointerType: 'pen', button: 0, buttons: 32 }), true);
    assert.equal(isStylusEraserEnd({ pointerType: 'pen', button: 0, buttons: 1 }), false);
    assert.equal(isStylusEraserEnd({ pointerType: 'mouse', button: 5, buttons: 32 }), false);
  });

  it('modulates brush size, opacity, angle, and calligraphic roundness from pen pressure & tilt', () => {
    const dyn = computeStylusDynamics(
      BASE_BRUSH,
      {
        x: 100,
        y: 100,
        pointerType: 'pen',
        pressure: 0.25,
        tiltX: 45,
        tiltY: 0,
        twist: 0,
        button: 0,
        buttons: 1,
      },
      {
        ...DEFAULT_TABLET_SETTINGS,
        pressureSize: true,
        pressureOpacity: true,
        tiltAngle: true,
        tiltRoundness: true,
        minSizePercent: 10,
      },
    );

    assert.equal(dyn.isEraserEnd, false);
    assert.ok(dyn.size < BASE_BRUSH.size && dyn.size >= 4, `Expected tapered size, got ${dyn.size}`);
    assert.ok(dyn.opacity < BASE_BRUSH.opacity, `Expected tapered opacity, got ${dyn.opacity}`);
    assert.ok(dyn.roundness < BASE_BRUSH.roundness, 'Tilt should flatten calligraphic roundness');
    assert.equal(dyn.angle, 0);
  });

  it('leaves mouse brush settings unchanged when pointerType is mouse', () => {
    const dyn = computeStylusDynamics(
      BASE_BRUSH,
      { x: 10, y: 10, pointerType: 'mouse', pressure: 0.5, tiltX: 0, tiltY: 0, twist: 0, button: 0, buttons: 1 },
      DEFAULT_TABLET_SETTINGS,
    );
    assert.equal(dyn.isEraserEnd, false);
    assert.equal(dyn.size, BASE_BRUSH.size);
    assert.equal(dyn.opacity, BASE_BRUSH.opacity);
  });
});
