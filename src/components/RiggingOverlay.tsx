import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  RigBone,
  RigSkeleton,
  RigToolMode,
  RigWeightPaintMode,
} from '../types/editor';
import {
  applyTwoBoneIKToBones,
  computeDefaultBoneWeights,
  computeWorldBoneTransforms,
  paintBoneWeight,
  weightToHeatmapRgb,
  wrapAngleRad,
} from '../engine/riggingEngine';

interface RiggingOverlayProps {
  rig: RigSkeleton;
  rigMode: RigToolMode;
  selectedBoneId: string | null;
  weightBrushRadius: number;
  weightBrushStrength: number;
  weightPaintMode: RigWeightPaintMode;
  showWeightHeatmap: boolean;
  docWidth: number;
  docHeight: number;
  zoom: number;
  onSelectBone: (boneId: string) => void;
  onUpdateRig: (next: RigSkeleton) => void;
}

export const RiggingOverlay: React.FC<RiggingOverlayProps> = ({
  rig,
  rigMode,
  selectedBoneId,
  weightBrushRadius,
  weightBrushStrength,
  weightPaintMode,
  showWeightHeatmap,
  docWidth,
  docHeight,
  zoom,
  onSelectBone,
  onUpdateRig,
}) => {
  const heatmapCanvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [hoverDocPt, setHoverDocPt] = useState<{ x: number; y: number } | null>(null);
  const [newBoneDraft, setNewBoneDraft] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);

  const dragRef = useRef<{
    kind: 'ik' | 'fk' | 'root-move' | 'weight' | 'add-bone';
    boneId: string;
    startDocX: number;
    startDocY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const transforms = useMemo(() => computeWorldBoneTransforms(rig.bones), [rig.bones]);
  const selectedBoneIdx = useMemo(() => {
    const idx = rig.bones.findIndex((b) => b.id === selectedBoneId);
    return idx >= 0 ? idx : 0;
  }, [rig.bones, selectedBoneId]);

  const activeBone = rig.bones[selectedBoneIdx] ?? null;

  // Render smooth interpolated Weight Paint Heatmap onto lightweight offscreen lattice canvas
  useEffect(() => {
    const canvas = heatmapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const show = rigMode === 'weight-paint' || showWeightHeatmap;
    if (!show || rig.bones.length === 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const { cols, rows, values } = rig.weights;
    const vCols = cols + 1;
    const boneCount = rig.bones.length;

    const cw = Math.max(2, cols * 3);
    const ch = Math.max(2, rows * 3);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const img = ctx.createImageData(cw, ch);
    const data = img.data;

    for (let y = 0; y < ch; y++) {
      const fyFull = (y / Math.max(1, ch - 1)) * rows;
      const r0 = Math.min(rows, Math.floor(fyFull));
      const r1 = Math.min(rows, r0 + 1);
      const ty = fyFull - r0;
      for (let x = 0; x < cw; x++) {
        const fxFull = (x / Math.max(1, cw - 1)) * cols;
        const c0 = Math.min(cols, Math.floor(fxFull));
        const c1 = Math.min(cols, c0 + 1);
        const tx = fxFull - c0;

        const w00 = values[(r0 * vCols + c0) * boneCount + selectedBoneIdx] ?? 0;
        const w10 = values[(r0 * vCols + c1) * boneCount + selectedBoneIdx] ?? 0;
        const w01 = values[(r1 * vCols + c0) * boneCount + selectedBoneIdx] ?? 0;
        const w11 = values[(r1 * vCols + c1) * boneCount + selectedBoneIdx] ?? 0;

        const w =
          w00 * (1 - tx) * (1 - ty) +
          w10 * tx * (1 - ty) +
          w01 * (1 - tx) * ty +
          w11 * tx * ty;

        const [rr, gg, bb] = weightToHeatmapRgb(w);
        const o = (y * cw + x) * 4;
        data[o] = rr;
        data[o + 1] = gg;
        data[o + 2] = bb;
        data[o + 3] = Math.round(68 + w * 140);
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [rig, rigMode, showWeightHeatmap, selectedBoneIdx]);

  const clientToDoc = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * docWidth,
      y: ((clientY - rect.top) / rect.height) * docHeight,
    };
  };

  const applyWeightStrokeAt = (docX: number, docY: number) => {
    const nextWeights = paintBoneWeight(
      rig.weights,
      rig.bones.length,
      selectedBoneIdx,
      docX,
      docY,
      weightBrushRadius,
      weightBrushStrength,
      weightPaintMode,
    );
    onUpdateRig({ ...rig, weights: nextWeights });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = clientToDoc(e.clientX, e.clientY);
    setHoverDocPt(pt);

    if (rigMode === 'weight-paint') {
      dragRef.current = {
        kind: 'weight',
        boneId: activeBone?.id || '',
        startDocX: pt.x,
        startDocY: pt.y,
        origOffsetX: 0,
        origOffsetY: 0,
      };
      applyWeightStrokeAt(pt.x, pt.y);
      return;
    }

    if (rigMode === 'add-bone') {
      dragRef.current = {
        kind: 'add-bone',
        boneId: activeBone?.id || '',
        startDocX: pt.x,
        startDocY: pt.y,
        origOffsetX: 0,
        origOffsetY: 0,
      };
      setNewBoneDraft({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      return;
    }

    // Hit test bone tip handles first, then root start handle, then bone body
    const hitRadius = Math.max(14, 18 / Math.max(0.2, zoom));
    let bestBoneId: string | null = null;
    let bestKind: 'ik' | 'fk' | 'root-move' = rigMode === 'ik' ? 'ik' : 'fk';
    let bestDist = hitRadius * 1.4;

    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i];
      const bone = rig.bones[i];
      const tipDist = Math.hypot(pt.x - t.worldEndX, pt.y - t.worldEndY);
      if (tipDist < bestDist) {
        bestDist = tipDist;
        bestBoneId = bone.id;
        bestKind = rigMode === 'ik' ? 'ik' : 'fk';
      }
      if (!bone.parentId) {
        const rootDist = Math.hypot(pt.x - t.worldStartX, pt.y - t.worldStartY);
        if (rootDist < bestDist) {
          bestDist = rootDist;
          bestBoneId = bone.id;
          bestKind = 'root-move';
        }
      }
    }

    // If not near a tip, check distance to bone segment body
    if (!bestBoneId) {
      let bodyBest = hitRadius * 1.6;
      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        const vx = t.worldEndX - t.worldStartX;
        const vy = t.worldEndY - t.worldStartY;
        const lenSq = Math.max(1, vx * vx + vy * vy);
        const proj = Math.max(
          0,
          Math.min(1, ((pt.x - t.worldStartX) * vx + (pt.y - t.worldStartY) * vy) / lenSq),
        );
        const px = t.worldStartX + proj * vx;
        const py = t.worldStartY + proj * vy;
        const d = Math.hypot(pt.x - px, pt.y - py);
        if (d < bodyBest) {
          bodyBest = d;
          bestBoneId = rig.bones[i].id;
          bestKind = rigMode === 'ik' ? 'ik' : 'fk';
        }
      }
    }

    if (bestBoneId) {
      onSelectBone(bestBoneId);
      const found = rig.bones.find((b) => b.id === bestBoneId);
      dragRef.current = {
        kind: bestKind,
        boneId: bestBoneId,
        startDocX: pt.x,
        startDocY: pt.y,
        origOffsetX: found?.poseOffsetX ?? 0,
        origOffsetY: found?.poseOffsetY ?? 0,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToDoc(e.clientX, e.clientY);
    setHoverDocPt(pt);
    const drag = dragRef.current;
    if (!drag) return;
    e.stopPropagation();

    if (drag.kind === 'weight') {
      applyWeightStrokeAt(pt.x, pt.y);
      return;
    }

    if (drag.kind === 'add-bone') {
      setNewBoneDraft({ x1: drag.startDocX, y1: drag.startDocY, x2: pt.x, y2: pt.y });
      return;
    }

    if (drag.kind === 'root-move') {
      const dx = pt.x - drag.startDocX;
      const dy = pt.y - drag.startDocY;
      const nextBones = rig.bones.map((b) =>
        b.id === drag.boneId
          ? { ...b, poseOffsetX: drag.origOffsetX + dx, poseOffsetY: drag.origOffsetY + dy }
          : b,
      );
      onUpdateRig({ ...rig, bones: nextBones });
      return;
    }

    if (drag.kind === 'ik') {
      const nextBones = applyTwoBoneIKToBones(rig.bones, drag.boneId, pt.x, pt.y);
      onUpdateRig({ ...rig, bones: nextBones });
      return;
    }

    // FK Rotate selected bone toward pointer
    const tMap = new Map(transforms.map((t) => [t.id, t]));
    const bt = tMap.get(drag.boneId);
    const bone = rig.bones.find((b) => b.id === drag.boneId);
    if (!bt || !bone) return;
    const parentDelta = bone.parentId ? tMap.get(bone.parentId)?.deltaAngle ?? 0 : 0;
    const desiredWorldAngle = Math.atan2(pt.y - bt.worldStartY, pt.x - bt.worldStartX);
    const nextLocalRot = wrapAngleRad(desiredWorldAngle - bone.bindAngle - parentDelta);
    const nextBones = rig.bones.map((b) =>
      b.id === drag.boneId ? { ...b, poseRotation: nextLocalRot } : b,
    );
    onUpdateRig({ ...rig, bones: nextBones });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (drag.kind === 'add-bone' && newBoneDraft) {
      const len = Math.hypot(
        newBoneDraft.x2 - newBoneDraft.x1,
        newBoneDraft.y2 - newBoneDraft.y1,
      );
      if (len >= 12) {
        const newId = `bone_${Date.now().toString(36)}`;
        const created: RigBone = {
          id: newId,
          name: `Bone ${rig.bones.length + 1}`,
          parentId: activeBone ? activeBone.id : null,
          bindX: newBoneDraft.x1,
          bindY: newBoneDraft.y1,
          length: len,
          bindAngle: Math.atan2(
            newBoneDraft.y2 - newBoneDraft.y1,
            newBoneDraft.x2 - newBoneDraft.x1,
          ),
          poseRotation: 0,
          poseOffsetX: 0,
          poseOffsetY: 0,
          color: '#38bdf8',
        };
        const nextBones = [...rig.bones, created];
        const nextWeights = computeDefaultBoneWeights(
          nextBones,
          rig.weights.boundsX,
          rig.weights.boundsY,
          rig.weights.boundsW,
          rig.weights.boundsH,
          rig.weights.cols,
          rig.weights.rows,
        );
        onUpdateRig({ ...rig, bones: nextBones, weights: nextWeights });
        onSelectBone(newId);
      }
      setNewBoneDraft(null);
    }

    dragRef.current = null;
  };

  const strokeUnit = Math.max(1, 2 / Math.max(0.2, zoom));
  const jointR = Math.max(3.5, 6 / Math.max(0.2, zoom));

  return (
    <div
      data-testid="rigging-canvas-overlay"
      className="absolute inset-0 pointer-events-none select-none z-20"
    >
      {/* Weight Paint Heatmap Overlay aligned to rig mesh bounds */}
      <canvas
        ref={heatmapCanvasRef}
        style={{
          position: 'absolute',
          left: `${(rig.weights.boundsX / docWidth) * 100}%`,
          top: `${(rig.weights.boundsY / docHeight) * 100}%`,
          width: `${(rig.weights.boundsW / docWidth) * 100}%`,
          height: `${(rig.weights.boundsH / docHeight) * 100}%`,
          opacity: rigMode === 'weight-paint' || showWeightHeatmap ? 0.68 : 0,
          pointerEvents: 'none',
          borderRadius: 4,
        }}
      />

      {/* Interactive SVG Skeleton Layer */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${docWidth} ${docHeight}`}
        preserveAspectRatio="none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setHoverDocPt(null)}
        className={`absolute inset-0 w-full h-full pointer-events-auto ${
          rigMode === 'weight-paint'
            ? 'cursor-crosshair'
            : rigMode === 'add-bone'
              ? 'cursor-cell'
              : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        {/* Subtle Rig Bounds Box */}
        <rect
          x={rig.weights.boundsX}
          y={rig.weights.boundsY}
          width={rig.weights.boundsW}
          height={rig.weights.boundsH}
          fill="none"
          stroke="rgba(56, 189, 248, 0.35)"
          strokeDasharray={`${strokeUnit * 3} ${strokeUnit * 2}`}
          strokeWidth={strokeUnit * 0.75}
        />

        {/* Bones (Tapered Diamond Wedges + Joint Nodes) */}
        {transforms.map((t, idx) => {
          const bone = rig.bones[idx];
          const isSelected = bone.id === (activeBone?.id ?? '');
          const dx = t.worldEndX - t.worldStartX;
          const dy = t.worldEndY - t.worldStartY;
          const len = Math.max(1, Math.hypot(dx, dy));
          const nx = -dy / len;
          const ny = dx / len;
          const halfW = Math.min(len * 0.14, Math.max(4, 9 / Math.max(0.25, zoom)));
          const midX = t.worldStartX + dx * 0.22;
          const midY = t.worldStartY + dy * 0.22;

          const polyPts = [
            `${t.worldStartX},${t.worldStartY}`,
            `${midX + nx * halfW},${midY + ny * halfW}`,
            `${t.worldEndX},${t.worldEndY}`,
            `${midX - nx * halfW},${midY - ny * halfW}`,
          ].join(' ');

          return (
            <g key={bone.id}>
              <polygon
                points={polyPts}
                fill={isSelected ? bone.color : 'rgba(15, 23, 42, 0.55)'}
                fillOpacity={isSelected ? 0.52 : 0.45}
                stroke={isSelected ? '#ffffff' : bone.color}
                strokeWidth={isSelected ? strokeUnit * 1.4 : strokeUnit}
                strokeLinejoin="round"
              />
              {/* Start Joint */}
              <circle
                cx={t.worldStartX}
                cy={t.worldStartY}
                r={bone.parentId ? jointR * 0.72 : jointR * 1.1}
                fill={bone.parentId ? '#0f172a' : '#f8fafc'}
                stroke={bone.color}
                strokeWidth={strokeUnit}
              />
              {/* End Tip Handle (Draggable IK/FK Target) */}
              <circle
                cx={t.worldEndX}
                cy={t.worldEndY}
                r={isSelected ? jointR * 1.05 : jointR * 0.85}
                fill={isSelected ? '#ffffff' : bone.color}
                stroke="#0f172a"
                strokeWidth={strokeUnit * 0.9}
              />
            </g>
          );
        })}

        {/* Draft line when drawing a new bone */}
        {newBoneDraft && (
          <line
            x1={newBoneDraft.x1}
            y1={newBoneDraft.y1}
            x2={newBoneDraft.x2}
            y2={newBoneDraft.y2}
            stroke="#38bdf8"
            strokeWidth={strokeUnit * 1.5}
            strokeDasharray={`${strokeUnit * 2} ${strokeUnit * 2}`}
          />
        )}

        {/* Weight Paint Brush Cursor Preview */}
        {rigMode === 'weight-paint' && hoverDocPt && (
          <circle
            cx={hoverDocPt.x}
            cy={hoverDocPt.y}
            r={weightBrushRadius}
            fill={
              weightPaintMode === 'add'
                ? 'rgba(250, 36, 40, 0.14)'
                : weightPaintMode === 'subtract'
                  ? 'rgba(18, 64, 180, 0.16)'
                  : 'rgba(56, 189, 248, 0.15)'
            }
            stroke="#ffffff"
            strokeWidth={strokeUnit}
            pointerEvents="none"
          />
        )}
      </svg>
    </div>
  );
};
