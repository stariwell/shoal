import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { hexToRgb, hsbToRgb, rgbToHex, rgbToHsb } from '../engine/color';
import {
  COLOR_WHEEL_MODES,
  computeWheelHarmonyNodes,
  cycleColorWheelMode,
  getTriangleVertices,
  hsvHueToWheelAngle,
  normalizeDeg,
  pointToTriangleSV,
  rotatingRingDragToWheelAngle,
  rotatingRingTapToWheelAngle,
  svToTrianglePoint,
  wheelAngleToHsvHue,
  wheelAngleToRotatingRingScreenAngle,
  type ColorWheelMode,
  type WheelHarmonyMode,
} from '../engine/colorWheel';

export interface ArtistColorWheelProps {
  color: string;
  onChange: (hex: string) => void;
  mode: ColorWheelMode;
  onChangeMode: (mode: ColorWheelMode) => void;
  harmony?: WheelHarmonyMode;
  onChangeHarmony?: (harmony: WheelHarmonyMode) => void;
  size?: number;
  compact?: boolean;
  showModePills?: boolean;
  showHarmonySwatches?: boolean;
}

type DragTarget = 'none' | 'ring' | 'inner' | 'disc';

const HARMONY_OPTIONS: Array<{ id: WheelHarmonyMode; label: string }> = [
  { id: 'none', label: 'Single' },
  { id: 'complementary', label: 'Comp' },
  { id: 'split-complementary', label: 'Split' },
  { id: 'analogous', label: 'Analog' },
  { id: 'triadic', label: 'Triad' },
  { id: 'tetradic', label: 'Tetrad' },
];

export const ArtistColorWheel: React.FC<ArtistColorWheelProps> = ({
  color,
  onChange,
  mode,
  onChangeMode,
  harmony: controlledHarmony,
  onChangeHarmony,
  size = 224,
  compact = false,
  showModePills = true,
  showHarmonySwatches = true,
}) => {
  const [internalHarmony, setInternalHarmony] = useState<WheelHarmonyMode>('complementary');
  const harmony = controlledHarmony ?? internalHarmony;
  const setHarmony = useCallback(
    (next: WheelHarmonyMode) => {
      if (onChangeHarmony) onChangeHarmony(next);
      else setInternalHarmony(next);
    },
    [onChangeHarmony],
  );

  // Preserve Hue when dragging into pure white (S=0) or pure black (V=0)
  const parsedHsb = useMemo(() => {
    const rgb = hexToRgb(color);
    return rgbToHsb(rgb.r, rgb.g, rgb.b);
  }, [color]);

  const stickyHueRef = useRef<number>(parsedHsb.h);
  if (parsedHsb.s > 2 && parsedHsb.b > 2) {
    stickyHueRef.current = parsedHsb.h;
  }
  const activeHue = parsedHsb.s > 2 && parsedHsb.b > 2 ? parsedHsb.h : stickyHueRef.current;
  const activeSat = parsedHsb.s;
  const activeVal = parsedHsb.b;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragTargetRef = useRef<DragTarget>('none');
  const ringDragRef = useRef<{
    startPtrDeg: number;
    startWheelAngle: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);

  // Wheel geometry metrics — maximized inner S/V triangle with sleek thin outer Hue ring
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.492;
  const ringThickness =
    mode === 'hsv-triangle'
      ? Math.max(8, Math.round(size * 0.062))
      : Math.max(10, Math.round(size * 0.082));
  const innerR = outerR - ringThickness;
  const innerPad = mode === 'hsv-triangle' ? 1.5 : Math.max(2.5, Math.round(size * 0.018));
  const innerWorkR = innerR - innerPad;
  const boxHalf = Math.floor(innerWorkR * Math.SQRT1_2 - 1);
  const boxLeft = cx - boxHalf;
  const boxTop = cy - boxHalf;
  const boxSize = boxHalf * 2;

  const wheelAngle = useMemo(() => hsvHueToWheelAngle(activeHue, mode), [activeHue, mode]);
  // Stationary upright equilateral S/V triangle: Pure Hue apex locked at 12 o'clock (0°)
  const triangleVerts = useMemo(
    () => getTriangleVertices(cx, cy, innerWorkR, 0),
    [cx, cy, innerWorkR],
  );

  const harmonyNodes = useMemo(
    () => computeWheelHarmonyNodes(activeHue, Math.max(15, activeSat), Math.max(20, activeVal), harmony, mode),
    [activeHue, activeSat, activeVal, harmony, mode],
  );

  const activeModeMeta = useMemo(
    () => COLOR_WHEEL_MODES.find((m) => m.id === mode) || COLOR_WHEEL_MODES[0],
    [mode],
  );

  // Paint high-DPI wheel onto canvas whenever hue/sat/val/mode/harmony/size updates
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pxSize = Math.round(size * dpr);
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize;
      canvas.height = pxSize;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    if (mode === 'polar-disc') {
      // Full 360° Polar Hue × Saturation Disc tinted by current Brightness
      const imgData = ctx.createImageData(pxSize, pxSize);
      const data = imgData.data;
      const discR = outerR * dpr;
      const cxPx = cx * dpr;
      const cyPx = cy * dpr;
      const vNorm = Math.max(12, activeVal);
      for (let py = 0; py < pxSize; py++) {
        const dy = py - cyPx;
        for (let px = 0; px < pxSize; px++) {
          const dx = px - cxPx;
          const dist = Math.hypot(dx, dy);
          if (dist <= discR + dpr) {
            const idx = (py * pxSize + px) * 4;
            const alpha = dist > discR - dpr ? Math.max(0, Math.min(1, (discR + 0.5 - dist) / (dpr * 1.1))) : 1;
            const angDeg = normalizeDeg((Math.atan2(dy, dx) * 180) / Math.PI + 90);
            const sat = Math.min(100, (dist / discR) * 100);
            const c = hsbToRgb(angDeg, sat, vNorm);
            data[idx] = c.r;
            data[idx + 1] = c.g;
            data[idx + 2] = c.b;
            data[idx + 3] = Math.round(alpha * 255);
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);

      // Subtle outer bezel ring
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Harmony connecting lines & reticles on disc
      const satR = (activeSat / 100) * outerR;
      if (harmony !== 'none' && harmonyNodes.length > 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1;
        for (const node of harmonyNodes) {
          if (node.isPrimary) continue;
          const rad = ((node.wheelAngleDeg - 90) * Math.PI) / 180;
          const nx = cx + Math.cos(rad) * satR;
          const ny = cy + Math.sin(rad) * satR;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = node.hex;
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Primary reticle on polar disc
      const pRad = ((wheelAngle - 90) * Math.PI) / 180;
      const pX = cx + Math.cos(pRad) * satR;
      const pY = cy + Math.sin(pRad) * satR;
      ctx.beginPath();
      ctx.arc(pX, pY, 7, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pX, pY, 8.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
      return;
    }

    // Modes 1, 2, 3: 360° Hue Ring (in `hsv-triangle`, the outer ring ROTATES around the stationary triangle!)
    const isRotatingRing = mode === 'hsv-triangle';
    const steps = 180;
    const midR = (outerR + innerR) / 2;
    ctx.lineCap = 'butt';
    for (let i = 0; i < steps; i++) {
      const deg0 = (i / steps) * 360;
      const deg1 = ((i + 1.35) / steps) * 360;
      const screenDeg0 = isRotatingRing ? wheelAngleToRotatingRingScreenAngle(deg0, wheelAngle) : deg0;
      const screenDeg1 = isRotatingRing ? screenDeg0 + (deg1 - deg0) : deg1;
      const rad0 = ((screenDeg0 - 90) * Math.PI) / 180;
      const rad1 = ((screenDeg1 - 90) * Math.PI) / 180;
      const hueForRing = wheelAngleToHsvHue(deg0, mode);
      const c = hsbToRgb(hueForRing, 100, 100);
      ctx.beginPath();
      ctx.arc(cx, cy, midR, rad0, rad1);
      ctx.strokeStyle = `rgb(${c.r},${c.g},${c.b})`;
      ctx.lineWidth = ringThickness;
      ctx.stroke();
    }

    // Clean inner & outer ring borders
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Inner Picker: Equilateral Triangle (hsv-triangle) OR Precision Square (hsv-square / ryb-painter)
    if (mode === 'hsv-triangle') {
      // Draw anti-aliased equilateral S/V triangle via clipped gradient stack
      const { hue: H, white: W, black: B } = triangleVerts;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(H.x, H.y);
      ctx.lineTo(W.x, W.y);
      ctx.lineTo(B.x, B.y);
      ctx.closePath();
      ctx.clip();

      // Base pure Hue fill
      const pureHueRgb = hsbToRgb(activeHue, 100, 100);
      ctx.fillStyle = `rgb(${pureHueRgb.r},${pureHueRgb.g},${pureHueRgb.b})`;
      ctx.fillRect(0, 0, size, size);

      // White vertex gradient (from W toward midpoint of H-B)
      const midHBx = (H.x + B.x) / 2;
      const midHBy = (H.y + B.y) / 2;
      const gradW = ctx.createLinearGradient(W.x, W.y, midHBx, midHBy);
      gradW.addColorStop(0, 'rgba(255,255,255,1)');
      gradW.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradW;
      ctx.fillRect(0, 0, size, size);

      // Black vertex gradient (from B toward midpoint of H-W)
      const midHWx = (H.x + W.x) / 2;
      const midHWy = (H.y + W.y) / 2;
      const gradB = ctx.createLinearGradient(B.x, B.y, midHWx, midHWy);
      gradB.addColorStop(0, 'rgba(0,0,0,1)');
      gradB.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradB;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();

      // Crisp triangle outline
      ctx.beginPath();
      ctx.moveTo(H.x, H.y);
      ctx.lineTo(W.x, W.y);
      ctx.lineTo(B.x, B.y);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Triangle S/V Reticle
      const pt = svToTrianglePoint(activeSat, activeVal, triangleVerts);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      // Inscribed Precision S/B Square (used by HSV Ring+Box & RYB Painter Wheel)
      const pureHueRgb = hsbToRgb(activeHue, 100, 100);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(boxLeft, boxTop, boxSize, boxSize, 4);
      ctx.clip();

      ctx.fillStyle = `rgb(${pureHueRgb.r},${pureHueRgb.g},${pureHueRgb.b})`;
      ctx.fillRect(boxLeft, boxTop, boxSize, boxSize);

      const whiteGrad = ctx.createLinearGradient(boxLeft, boxTop, boxLeft + boxSize, boxTop);
      whiteGrad.addColorStop(0, 'rgba(255,255,255,1)');
      whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = whiteGrad;
      ctx.fillRect(boxLeft, boxTop, boxSize, boxSize);

      const blackGrad = ctx.createLinearGradient(boxLeft, boxTop, boxLeft, boxTop + boxSize);
      blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
      blackGrad.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.fillStyle = blackGrad;
      ctx.fillRect(boxLeft, boxTop, boxSize, boxSize);
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(boxLeft, boxTop, boxSize, boxSize, 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Square S/B Reticle
      const sx = boxLeft + (activeSat / 100) * boxSize;
      const sy = boxTop + ((100 - activeVal) / 100) * boxSize;
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, 7.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Secondary Harmony Nodes on Hue Ring
    if (harmony !== 'none' && harmonyNodes.length > 1) {
      for (const node of harmonyNodes) {
        if (node.isPrimary) continue;
        const nodeScreenDeg = isRotatingRing
          ? wheelAngleToRotatingRingScreenAngle(node.wheelAngleDeg, wheelAngle)
          : node.wheelAngleDeg;
        const rad = ((nodeScreenDeg - 90) * Math.PI) / 180;
        const hx = cx + Math.cos(rad) * midR;
        const hy = cy + Math.sin(rad) * midR;
        ctx.beginPath();
        ctx.arc(hx, hy, 4, 0, Math.PI * 2);
        ctx.fillStyle = node.hex;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // Primary Hue Ring Indicator: fixed at 12 o'clock apex when outer ring rotates, or moves on ring for Square/RYB
    const primaryScreenDeg = isRotatingRing ? 0 : wheelAngle;
    const hRad = ((primaryScreenDeg - 90) * Math.PI) / 180;
    const hX = cx + Math.cos(hRad) * midR;
    const hY = cy + Math.sin(hRad) * midR;
    const ringPure = hsbToRgb(activeHue, 100, 100);

    if (isRotatingRing) {
      // Crisp 12 o'clock dial pointer notch + active hue ring reticle locked above stationary triangle apex
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, cy - outerR - 1);
      ctx.lineTo(cx + 4.5, cy - outerR - 1);
      ctx.lineTo(cx, cy - outerR + 4.5);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    const ringKnobR = Math.max(4.5, ringThickness * 0.48);
    ctx.beginPath();
    ctx.arc(hX, hY, ringKnobR, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${ringPure.r},${ringPure.g},${ringPure.b})`;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hX, hY, ringKnobR + 1.1, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.restore();
  }, [
    size,
    mode,
    color,
    activeHue,
    activeSat,
    activeVal,
    wheelAngle,
    triangleVerts,
    harmony,
    harmonyNodes,
    cx,
    cy,
    outerR,
    innerR,
    ringThickness,
    boxLeft,
    boxTop,
    boxSize,
  ]);

  const applyPointerAt = useCallback(
    (clientX: number, clientY: number, target: DragTarget) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / Math.max(1, rect.width)) * size;
      const y = ((clientY - rect.top) / Math.max(1, rect.height)) * size;
      const dx = x - cx;
      const dy = y - cy;

      if (target === 'disc') {
        const angDeg = normalizeDeg((Math.atan2(dy, dx) * 180) / Math.PI + 90);
        const sat = Math.max(0, Math.min(100, Math.round((Math.hypot(dx, dy) / outerR) * 100)));
        stickyHueRef.current = angDeg;
        const rgb = hsbToRgb(angDeg, sat, Math.max(12, activeVal));
        onChange(rgbToHex(rgb.r, rgb.g, rgb.b));
        return;
      }

      if (target === 'ring') {
        const angDeg = normalizeDeg((Math.atan2(dy, dx) * 180) / Math.PI + 90);
        let nextWheelAngle = angDeg;
        if (mode === 'hsv-triangle' && ringDragRef.current) {
          nextWheelAngle = rotatingRingDragToWheelAngle(
            ringDragRef.current.startWheelAngle,
            ringDragRef.current.startPtrDeg,
            angDeg,
          );
        }
        const nextHsvHue = wheelAngleToHsvHue(nextWheelAngle, mode);
        stickyHueRef.current = nextHsvHue;
        const rgb = hsbToRgb(nextHsvHue, Math.max(8, activeSat), Math.max(12, activeVal));
        onChange(rgbToHex(rgb.r, rgb.g, rgb.b));
        return;
      }

      if (target === 'inner') {
        if (mode === 'hsv-triangle') {
          const { s, v } = pointToTriangleSV(x, y, triangleVerts);
          const rgb = hsbToRgb(activeHue, s, v);
          onChange(rgbToHex(rgb.r, rgb.g, rgb.b));
        } else {
          const s = Math.max(0, Math.min(100, Math.round(((x - boxLeft) / Math.max(1, boxSize)) * 100)));
          const v = Math.max(0, Math.min(100, Math.round((1 - (y - boxTop) / Math.max(1, boxSize)) * 100)));
          const rgb = hsbToRgb(activeHue, s, v);
          onChange(rgbToHex(rgb.r, rgb.g, rgb.b));
        }
      }
    },
    [size, cx, cy, outerR, mode, activeHue, activeSat, activeVal, triangleVerts, boxLeft, boxTop, boxSize, onChange],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * size;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * size;
    const dist = Math.hypot(x - cx, y - cy);

    let target: DragTarget = 'inner';
    if (mode === 'polar-disc') {
      target = 'disc';
    } else if (mode === 'hsv-triangle') {
      // Prioritize triangle interior + vertex corners so thin ring never steals triangle corner clicks
      const { hue: A, white: B, black: C } = triangleVerts;
      const denom = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
      const wA = denom !== 0 ? ((B.y - C.y) * (x - C.x) + (C.x - B.x) * (y - C.y)) / denom : -1;
      const wB = denom !== 0 ? ((C.y - A.y) * (x - C.x) + (A.x - C.x) * (y - C.y)) / denom : -1;
      const wC = 1 - wA - wB;
      const insideTriangle = wA >= -0.02 && wB >= -0.02 && wC >= -0.02;
      if (insideTriangle && dist < innerR + 1) {
        target = 'inner';
      } else if (dist >= innerR - 3) {
        target = 'ring';
      } else {
        target = 'inner';
      }
    } else if (dist >= innerR - 3) {
      target = 'ring';
    } else {
      target = 'inner';
    }
    dragTargetRef.current = target;
    if (target === 'ring' && mode === 'hsv-triangle') {
      const startPtrDeg = normalizeDeg((Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90);
      ringDragRef.current = {
        startPtrDeg,
        startWheelAngle: wheelAngle,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
      };
      return;
    }
    ringDragRef.current = null;
    applyPointerAt(e.clientX, e.clientY, target);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragTargetRef.current === 'none') return;
    e.preventDefault();
    if (ringDragRef.current) {
      const d = Math.hypot(
        e.clientX - ringDragRef.current.startClientX,
        e.clientY - ringDragRef.current.startClientY,
      );
      if (d > 3) ringDragRef.current.moved = true;
    }
    applyPointerAt(e.clientX, e.clientY, dragTargetRef.current);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragTargetRef.current === 'none') return;
    // Quick tap on the rotating Hue ring selects the clicked color and rotates it straight to 12 o'clock
    if (dragTargetRef.current === 'ring' && mode === 'hsv-triangle' && ringDragRef.current && !ringDragRef.current.moved) {
      const tappedWheelAngle = rotatingRingTapToWheelAngle(
        ringDragRef.current.startPtrDeg,
        ringDragRef.current.startWheelAngle,
      );
      const nextHsvHue = wheelAngleToHsvHue(tappedWheelAngle, mode);
      stickyHueRef.current = nextHsvHue;
      const rgb = hsbToRgb(nextHsvHue, Math.max(8, activeSat), Math.max(12, activeVal));
      onChange(rgbToHex(rgb.r, rgb.g, rgb.b));
    }
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    dragTargetRef.current = 'none';
    ringDragRef.current = null;
  };

  return (
    <div className="flex flex-col items-center gap-1.5 select-none" data-testid="artist-color-wheel" data-wheel-mode={mode}>
      {/* Wheel Mode Header + 1-Click Cycle Button */}
      <div className="w-full flex items-center justify-between gap-1">
        <span className="text-[10px] font-semibold text-[var(--ps-text-muted)] truncate" title={activeModeMeta.description}>
          {compact ? activeModeMeta.shortLabel : activeModeMeta.label}
        </span>
        <button
          type="button"
          data-testid="cycle-wheel-mode-btn"
          title="Cycle Artist Color Wheel (HSV Ring+Tri → HSV Box → RYB Painter → Harmony Disc)"
          onClick={() => onChangeMode(cycleColorWheelMode(mode, 1))}
          className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] border border-[var(--ps-border-subtle)] text-[9.5px] font-medium text-[var(--ps-text)] flex items-center gap-1 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-2.5 h-2.5 text-[var(--ps-accent-bright)]" />
          <span>Cycle</span>
        </button>
      </div>

      {/* Direct Wheel Mode Switcher Bar */}
      {showModePills && (
        <div className="w-full grid grid-cols-4 gap-0.5 bg-[var(--ps-bg-app)] p-0.5 rounded border border-[var(--ps-border)]">
          {COLOR_WHEEL_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`wheel-mode-${m.id}`}
              title={m.description}
              onClick={() => onChangeMode(m.id)}
              className={`py-0.5 px-1 rounded text-[9px] font-medium truncate cursor-pointer transition-colors ${
                mode === m.id
                  ? 'bg-[var(--ps-accent)] text-white'
                  : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              {m.shortLabel}
            </button>
          ))}
        </div>
      )}

      {/* Interactive High-DPI Color Wheel Canvas */}
      <canvas
        ref={canvasRef}
        aria-label={`${activeModeMeta.label} color picker`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ width: size, height: size, touchAction: 'none' }}
        className="cursor-crosshair block shrink-0"
      />

      {/* Dedicated Value / Brightness Bar when in Polar Disc mode */}
      {mode === 'polar-disc' && (
        <label className="w-full flex items-center gap-1.5 text-[10px]">
          <span className="text-[var(--ps-text-muted)] w-5">Val</span>
          <input
            type="range"
            aria-label="Color wheel brightness value"
            min={0}
            max={100}
            value={activeVal}
            onChange={(e) => {
              const rgb = hsbToRgb(activeHue, activeSat, Number(e.target.value));
              onChange(rgbToHex(rgb.r, rgb.g, rgb.b));
            }}
            className="flex-1 ps-slider"
          />
          <span className="w-7 text-right font-mono-num">{activeVal}%</span>
        </label>
      )}

      {/* Harmony Rule Selector & Live Clickable Swatches */}
      {showHarmonySwatches && (
        <div className="w-full space-y-1 overflow-hidden">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[9.5px] font-medium text-[var(--ps-text-muted)] truncate">
              {mode === 'ryb-painter' ? 'RYB Harmony' : 'Harmony'}
            </span>
            {compact && (
              <span className="text-[9px] text-[var(--ps-text-dim)] truncate">
                {HARMONY_OPTIONS.find((o) => o.id === harmony)?.label}
              </span>
            )}
          </div>
          <div className={`w-full grid ${compact ? 'grid-cols-3' : 'grid-cols-6'} gap-0.5`}>
            {HARMONY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHarmony(opt.id)}
                className={`px-1 py-0.5 rounded text-[8.5px] truncate text-center cursor-pointer transition-colors ${
                  harmony === opt.id
                    ? 'bg-[var(--ps-accent)] text-white font-medium'
                    : 'bg-[var(--ps-bg-control)]/50 text-[var(--ps-text-dim)] hover:text-[var(--ps-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {harmony !== 'none' && (
            <div className="flex items-center gap-1">
              {harmonyNodes.map((node, idx) => (
                <button
                  key={`${node.hex}-${idx}`}
                  type="button"
                  title={`Pick harmony color ${node.hex.toUpperCase()}`}
                  onClick={() => onChange(node.hex)}
                  className={`flex-1 ${compact ? 'h-5' : 'h-4'} rounded-[3px] border cursor-pointer transition-transform hover:scale-y-110 ${
                    node.isPrimary ? 'border-white/90' : 'border-black/40'
                  }`}
                  style={{ backgroundColor: node.hex }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
