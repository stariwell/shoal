import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TABLET_SETTINGS,
  applyPressureCurve,
  computeApplePencilTiltShading,
  computeStylusDynamics,
  isStylusEraserEnd,
  resolveApplePencilDoubleTapAction,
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

describe('Drawing Tablet & Apple Pencil Stylus Engine', () => {
  it('applies soft, linear, and firm pressure curves monotonically', () => {
    const soft = applyPressureCurve(0.5, 'soft');
    const linear = applyPressureCurve(0.5, 'linear');
    const firm = applyPressureCurve(0.5, 'firm');
    assert.ok(soft > linear, `Expected soft (${soft}) > linear (${linear})`);
    assert.ok(linear > firm, `Expected linear (${linear}) > firm (${firm})`);
    assert.equal(applyPressureCurve(0, 'linear'), 0);
    assert.equal(applyPressureCurve(1, 'firm'), 1);
  });

  it('rejects touch palm input when palmRejection or applePencilOnly is enabled and allows pen/mouse', () => {
    assert.equal(shouldRejectPalm('touch', { ...DEFAULT_TABLET_SETTINGS, palmRejection: true }), true);
    assert.equal(shouldRejectPalm('touch', { ...DEFAULT_TABLET_SETTINGS, palmRejection: false, applePencilOnly: true }), true);
    assert.equal(shouldRejectPalm('pen', { ...DEFAULT_TABLET_SETTINGS, applePencilOnly: true }), false);
    assert.equal(shouldRejectPalm('mouse', { ...DEFAULT_TABLET_SETTINGS, palmRejection: true }), false);
    assert.equal(shouldRejectPalm('touch', { ...DEFAULT_TABLET_SETTINGS, palmRejection: false, applePencilOnly: false }), false);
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
    assert.ok(dyn.tiltShadingFactor > 0.3, '45° tilt should engage broad-side tilt shading');
  });

  it('computes Apple Pencil broad-side tilt shading and Barrel Roll (twist) accurately', () => {
    const upright = computeApplePencilTiltShading(0, 0);
    assert.equal(upright.altitudeDeg, 90);
    assert.equal(upright.shadingFactor, 0);

    const tilted = computeApplePencilTiltShading(0, 60);
    assert.equal(Math.round(tilted.altitudeDeg), 30);
    assert.equal(Math.round(tilted.azimuthDeg), 90);
    assert.ok(tilted.shadingFactor > 0.75, `Expected strong tilt shading at 60°, got ${tilted.shadingFactor}`);

    const dynUpright = computeStylusDynamics(
      BASE_BRUSH,
      { x: 0, y: 0, pointerType: 'pen', pressure: 0.7, tiltX: 0, tiltY: 0, twist: 0, buttons: 1 },
      { ...DEFAULT_TABLET_SETTINGS, tiltShading: true },
    );
    const dynShaded = computeStylusDynamics(
      BASE_BRUSH,
      { x: 0, y: 0, pointerType: 'pen', pressure: 0.7, tiltX: 0, tiltY: 60, twist: 135, buttons: 1 },
      { ...DEFAULT_TABLET_SETTINGS, tiltShading: true, tiltAngle: true },
    );
    assert.ok(dynShaded.size > dynUpright.size * 1.5, 'Broad-side tilt shading should widen stroke footprint');
    assert.ok(dynShaded.opacity < dynUpright.opacity, 'Broad-side tilt shading should soften graphite density');
    assert.equal(dynShaded.angle, 135, 'Apple Pencil Pro Barrel Roll (twist) should rotate brush tip');
  });

  it('resolves Apple Pencil 2 Double-Tap / Pro Squeeze actions cleanly', () => {
    assert.deepEqual(resolveApplePencilDoubleTapAction('eraser', 'brush', 'pencil'), { kind: 'tool', tool: 'eraser' });
    assert.deepEqual(resolveApplePencilDoubleTapAction('eraser', 'eraser', 'pencil'), { kind: 'tool', tool: 'pencil' });
    assert.deepEqual(resolveApplePencilDoubleTapAction('quickmenu', 'brush'), { kind: 'quickmenu' });
    assert.deepEqual(resolveApplePencilDoubleTapAction('eyedropper', 'brush', 'brush'), { kind: 'tool', tool: 'eyedropper' });
    assert.deepEqual(resolveApplePencilDoubleTapAction('undo', 'brush'), { kind: 'undo' });
    assert.deepEqual(resolveApplePencilDoubleTapAction('none', 'brush'), { kind: 'none' });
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
    assert.equal(dyn.tiltShadingFactor, 0);
  });
});
