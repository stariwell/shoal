import type {
  RigBone,
  RigMeshWeights,
  RigSkeleton,
  RigTemplateId,
  RigWeightPaintMode,
} from '../types/editor';

export interface SilhouetteMetrics {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  /** Horizontal span [leftX, rightX] sampled at normalized vertical fractions */
  spanAt: (normY: number) => { left: number; right: number; center: number; width: number };
}

export interface WorldBoneTransform {
  id: string;
  bindStartX: number;
  bindStartY: number;
  bindEndX: number;
  bindEndY: number;
  bindAngle: number;
  worldStartX: number;
  worldStartY: number;
  worldEndX: number;
  worldEndY: number;
  worldAngle: number;
  deltaAngle: number;
}

const BONE_PALETTE = [
  '#38bdf8', // Pelvis/Root - cyan
  '#60a5fa', // Spine - blue
  '#818cf8', // Chest - indigo
  '#f472b6', // Head - pink
  '#34d399', // Left Arm - emerald
  '#10b981', // Left Forearm
  '#fbbf24', // Right Arm - amber
  '#f59e0b', // Right Forearm
  '#a78bfa', // Left Thigh - violet
  '#8b5cf6', // Left Shin
  '#fb7185', // Right Thigh - rose
  '#f43f5e', // Right Shin
  '#2dd4bf', // Tail/Extra - teal
];

/**
 * Analyzes an RGBA layer's opaque pixel silhouette to locate character bounds,
 * centroid, and horizontal limb spans at arbitrary heights.
 */
export function analyzeAlphaSilhouette(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 20,
): SilhouetteMetrics | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (rgba[(rowOff + x) * 4 + 3] >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        sumX += x;
        sumY += y;
        count++;
      }
    }
  }

  if (count < 8 || maxX <= minX || maxY <= minY) return null;

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const centerX = sumX / count;
  const centerY = sumY / count;

  const spanAt = (normY: number) => {
    const ty = Math.max(minY, Math.min(maxY, Math.round(minY + Math.max(0, Math.min(1, normY)) * (bh - 1))));
    const bandHalf = Math.max(1, Math.round(bh * 0.03));
    let left = maxX;
    let right = minX;
    let found = false;
    for (let y = Math.max(minY, ty - bandHalf); y <= Math.min(maxY, ty + bandHalf); y++) {
      const rowOff = y * width;
      for (let x = minX; x <= maxX; x++) {
        if (rgba[(rowOff + x) * 4 + 3] >= alphaThreshold) {
          if (x < left) left = x;
          if (x > right) right = x;
          found = true;
        }
      }
    }
    if (!found) {
      return { left: minX, right: maxX, center: centerX, width: bw };
    }
    return { left, right, center: (left + right) * 0.5, width: Math.max(2, right - left) };
  };

  return { minX, minY, maxX, maxY, width: bw, height: bh, centerX, centerY, spanAt };
}

function makeBone(
  id: string,
  name: string,
  parentId: string | null,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  colorIdx: number,
): RigBone {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.max(8, Math.hypot(dx, dy));
  const bindAngle = Math.atan2(dy, dx);
  return {
    id,
    name,
    parentId,
    bindX: x1,
    bindY: y1,
    length,
    bindAngle,
    poseRotation: 0,
    poseOffsetX: 0,
    poseOffsetY: 0,
    color: BONE_PALETTE[colorIdx % BONE_PALETTE.length],
  };
}

/**
 * Automatically generates a hierarchical 2D skeletal rig fitted tightly inside the
 * layer's painted alpha silhouette (with fallback to centered canvas rig if blank).
 */
export function autoRigFromAlphaSilhouette(
  rgba: Uint8ClampedArray,
  docWidth: number,
  docHeight: number,
  layerId: string,
  template: RigTemplateId = 'biped',
  gridCols = 16,
  gridRows = 16,
): RigSkeleton {
  const metrics = analyzeAlphaSilhouette(rgba, docWidth, docHeight);
  const bx = metrics ? metrics.minX : Math.round(docWidth * 0.25);
  const by = metrics ? metrics.minY : Math.round(docHeight * 0.12);
  const bw = metrics ? metrics.width : Math.round(docWidth * 0.5);
  const bh = metrics ? metrics.height : Math.round(docHeight * 0.76);
  const cx = metrics ? metrics.centerX : bx + bw * 0.5;

  const spanAt = metrics
    ? metrics.spanAt
    : (t: number) => ({
        left: bx + bw * (t < 0.2 ? 0.35 : 0.12),
        right: bx + bw * (t < 0.2 ? 0.65 : 0.88),
        center: cx,
        width: bw * (t < 0.2 ? 0.3 : 0.76),
      });

  const bones: RigBone[] = [];

  if (template === 'biped') {
    const headSpan = spanAt(0.11);
    const shoulderSpan = spanAt(0.28);
    const waistSpan = spanAt(0.50);
    const hipSpan = spanAt(0.58);
    const kneeSpan = spanAt(0.76);
    const footSpan = spanAt(0.95);

    const pelvisX = waistSpan.center;
    const pelvisY = by + bh * 0.54;
    const spineMidY = by + bh * 0.40;
    const chestY = by + bh * 0.26;
    const headTopY = by + bh * 0.05;

    const shoulderHalf = Math.max(bw * 0.14, Math.min(bw * 0.32, shoulderSpan.width * 0.26));
    const armReachHalf = Math.max(shoulderHalf + bw * 0.12, shoulderSpan.width * 0.46);
    const hipHalf = Math.max(bw * 0.08, Math.min(bw * 0.22, hipSpan.width * 0.24));

    bones.push(
      makeBone('pelvis', 'Pelvis (Root)', null, pelvisX, pelvisY, pelvisX, spineMidY, 0),
      makeBone('spine', 'Spine', 'pelvis', pelvisX, spineMidY, shoulderSpan.center, chestY, 1),
      makeBone('head', 'Head', 'spine', shoulderSpan.center, chestY, headSpan.center, headTopY, 3),
      // Left Arm
      makeBone(
        'l_upper_arm',
        'L Upper Arm',
        'spine',
        shoulderSpan.center - shoulderHalf,
        chestY + bh * 0.02,
        shoulderSpan.center - (shoulderHalf + armReachHalf) * 0.52,
        by + bh * 0.41,
        4,
      ),
      makeBone(
        'l_forearm',
        'L Forearm',
        'l_upper_arm',
        shoulderSpan.center - (shoulderHalf + armReachHalf) * 0.52,
        by + bh * 0.41,
        Math.max(bx + 4, shoulderSpan.center - armReachHalf),
        by + bh * 0.54,
        5,
      ),
      // Right Arm
      makeBone(
        'r_upper_arm',
        'R Upper Arm',
        'spine',
        shoulderSpan.center + shoulderHalf,
        chestY + bh * 0.02,
        shoulderSpan.center + (shoulderHalf + armReachHalf) * 0.52,
        by + bh * 0.41,
        6,
      ),
      makeBone(
        'r_forearm',
        'R Forearm',
        'r_upper_arm',
        shoulderSpan.center + (shoulderHalf + armReachHalf) * 0.52,
        by + bh * 0.41,
        Math.min(bx + bw - 4, shoulderSpan.center + armReachHalf),
        by + bh * 0.54,
        7,
      ),
      // Left Leg
      makeBone(
        'l_thigh',
        'L Thigh',
        'pelvis',
        pelvisX - hipHalf,
        pelvisY + bh * 0.02,
        Math.max(bx + 4, kneeSpan.center - hipHalf * 1.1),
        by + bh * 0.75,
        8,
      ),
      makeBone(
        'l_shin',
        'L Shin',
        'l_thigh',
        Math.max(bx + 4, kneeSpan.center - hipHalf * 1.1),
        by + bh * 0.75,
        Math.max(bx + 4, footSpan.center - hipHalf * 1.15),
        by + bh * 0.95,
        9,
      ),
      // Right Leg
      makeBone(
        'r_thigh',
        'R Thigh',
        'pelvis',
        pelvisX + hipHalf,
        pelvisY + bh * 0.02,
        Math.min(bx + bw - 4, kneeSpan.center + hipHalf * 1.1),
        by + bh * 0.75,
        10,
      ),
      makeBone(
        'r_shin',
        'R Shin',
        'r_thigh',
        Math.min(bx + bw - 4, kneeSpan.center + hipHalf * 1.1),
        by + bh * 0.75,
        Math.min(bx + bw - 4, footSpan.center + hipHalf * 1.15),
        by + bh * 0.95,
        11,
      ),
    );
  } else if (template === 'quadruped') {
    const midY = by + bh * 0.44;
    const chestX = bx + bw * 0.68;
    const hipX = bx + bw * 0.30;
    const headX = bx + bw * 0.90;
    const headY = by + bh * 0.22;
    const tailX = bx + bw * 0.08;
    const tailY = by + bh * 0.32;
    const kneeY = by + bh * 0.72;
    const pawY = by + bh * 0.95;

    bones.push(
      makeBone('pelvis', 'Pelvis (Root)', null, hipX, midY, (hipX + chestX) * 0.5, midY, 0),
      makeBone('chest', 'Chest', 'pelvis', (hipX + chestX) * 0.5, midY, chestX, midY - bh * 0.04, 1),
      makeBone('neck', 'Neck & Head', 'chest', chestX, midY - bh * 0.04, headX, headY, 3),
      makeBone('tail_1', 'Tail Base', 'pelvis', hipX, midY, (hipX + tailX) * 0.5, (midY + tailY) * 0.5, 12),
      makeBone('tail_2', 'Tail Tip', 'tail_1', (hipX + tailX) * 0.5, (midY + tailY) * 0.5, tailX, tailY, 4),
      makeBone('front_upper', 'Front Upper Leg', 'chest', chestX, midY, chestX + bw * 0.04, kneeY, 6),
      makeBone('front_lower', 'Front Lower Leg', 'front_upper', chestX + bw * 0.04, kneeY, chestX + bw * 0.06, pawY, 7),
      makeBone('back_upper', 'Back Upper Leg', 'pelvis', hipX, midY, hipX - bw * 0.04, kneeY, 8),
      makeBone('back_lower', 'Back Lower Leg', 'back_upper', hipX - bw * 0.04, kneeY, hipX - bw * 0.06, pawY, 9),
    );
  } else {
    // Chain / Tail / Tentacle along longest axis
    const links = 6;
    const horizontal = bw > bh * 1.15;
    for (let i = 0; i < links; i++) {
      const t0 = i / links;
      const t1 = (i + 1) / links;
      const x1 = horizontal ? bx + bw * (0.06 + t0 * 0.88) : cx;
      const y1 = horizontal ? by + bh * 0.5 : by + bh * (0.94 - t0 * 0.88);
      const x2 = horizontal ? bx + bw * (0.06 + t1 * 0.88) : cx;
      const y2 = horizontal ? by + bh * 0.5 : by + bh * (0.94 - t1 * 0.88);
      bones.push(
        makeBone(
          `chain_${i + 1}`,
          i === 0 ? 'Chain Root' : `Segment ${i + 1}`,
          i === 0 ? null : `chain_${i}`,
          x1,
          y1,
          x2,
          y2,
          i,
        ),
      );
    }
  }

  // Pad bounds slightly around silhouette for smooth limb deformation room
  const padX = Math.max(12, Math.round(bw * 0.12));
  const padY = Math.max(12, Math.round(bh * 0.12));
  const boundsX = Math.max(0, bx - padX);
  const boundsY = Math.max(0, by - padY);
  const boundsW = Math.min(docWidth - boundsX, bw + padX * 2);
  const boundsH = Math.min(docHeight - boundsY, bh + padY * 2);

  const weights = computeDefaultBoneWeights(bones, boundsX, boundsY, boundsW, boundsH, gridCols, gridRows);

  return {
    id: `rig_${Date.now().toString(36)}`,
    layerId,
    template,
    bones,
    weights,
    keyframes: [],
  };
}

/**
 * Computes Forward Kinematics (FK) world-space bind & posed transforms for all bones.
 */
export function computeWorldBoneTransforms(bones: RigBone[]): WorldBoneTransform[] {
  const byId = new Map<string, RigBone>();
  bones.forEach((b) => byId.set(b.id, b));
  const resolved = new Map<string, WorldBoneTransform>();

  const resolve = (bone: RigBone): WorldBoneTransform => {
    const existing = resolved.get(bone.id);
    if (existing) return existing;

    const bindStartX = bone.bindX;
    const bindStartY = bone.bindY;
    const bindEndX = bindStartX + Math.cos(bone.bindAngle) * bone.length;
    const bindEndY = bindStartY + Math.sin(bone.bindAngle) * bone.length;

    let worldStartX = bindStartX + bone.poseOffsetX;
    let worldStartY = bindStartY + bone.poseOffsetY;
    let deltaAngle = bone.poseRotation;

    if (bone.parentId && byId.has(bone.parentId)) {
      const parent = resolve(byId.get(bone.parentId)!);
      // Transform child's bind start point around parent's bind start using parent's world delta
      const relX = bindStartX - parent.bindStartX;
      const relY = bindStartY - parent.bindStartY;
      const cosP = Math.cos(parent.deltaAngle);
      const sinP = Math.sin(parent.deltaAngle);
      worldStartX = parent.worldStartX + relX * cosP - relY * sinP + bone.poseOffsetX;
      worldStartY = parent.worldStartY + relX * sinP + relY * cosP + bone.poseOffsetY;
      deltaAngle = parent.deltaAngle + bone.poseRotation;
    }

    const worldAngle = bone.bindAngle + deltaAngle;
    const worldEndX = worldStartX + Math.cos(worldAngle) * bone.length;
    const worldEndY = worldStartY + Math.sin(worldAngle) * bone.length;

    const result: WorldBoneTransform = {
      id: bone.id,
      bindStartX,
      bindStartY,
      bindEndX,
      bindEndY,
      bindAngle: bone.bindAngle,
      worldStartX,
      worldStartY,
      worldEndX,
      worldEndY,
      worldAngle,
      deltaAngle,
    };
    resolved.set(bone.id, result);
    return result;
  };

  return bones.map((b) => resolve(b));
}

export function wrapAngleRad(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Analytical 2-Bone Inverse Kinematics solver (Law of Cosines).
 * Returns world angles (angle1, angle2) for upper & lower limb segments reaching toward target.
 */
export function solveTwoBoneIK(
  rootX: number,
  rootY: number,
  len1: number,
  len2: number,
  targetX: number,
  targetY: number,
  bendSign: 1 | -1 = 1,
): { angle1: number; angle2: number; elbowX: number; elbowY: number } {
  const dx = targetX - rootX;
  const dy = targetY - rootY;
  const minDist = Math.max(1e-3, Math.abs(len1 - len2) + 0.5);
  const maxDist = Math.max(minDist + 0.5, len1 + len2 - 0.5);
  const dist = Math.max(minDist, Math.min(maxDist, Math.hypot(dx, dy)));

  const baseAngle = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist)));
  const alpha = Math.acos(cosA);
  const angle1 = baseAngle + bendSign * alpha;

  const elbowX = rootX + Math.cos(angle1) * len1;
  const elbowY = rootY + Math.sin(angle1) * len1;
  const angle2 = Math.atan2(targetY - elbowY, targetX - elbowX);

  return { angle1, angle2, elbowX, elbowY };
}

/**
 * Applies either 2-Bone IK (if bone has a parent) or direct FK aim rotation so dragging
 * a bone tip moves limbs naturally toward (targetX, targetY).
 */
export function applyTwoBoneIKToBones(
  bones: RigBone[],
  endBoneId: string,
  targetX: number,
  targetY: number,
): RigBone[] {
  const transforms = computeWorldBoneTransforms(bones);
  const tMap = new Map(transforms.map((t) => [t.id, t]));
  const bMap = new Map(bones.map((b) => [b.id, b]));
  const endBone = bMap.get(endBoneId);
  if (!endBone) return bones;

  const endT = tMap.get(endBoneId);
  if (!endT) return bones;

  const parentBone = endBone.parentId ? bMap.get(endBone.parentId) : undefined;
  const parentT = parentBone ? tMap.get(parentBone.id) : undefined;

  // Single-bone aim if no parent or parent is root spine with multiple children
  if (!parentBone || !parentT) {
    const desiredWorld = Math.atan2(targetY - endT.worldStartY, targetX - endT.worldStartX);
    const desiredDelta = wrapAngleRad(desiredWorld - endBone.bindAngle);
    return bones.map((b) => (b.id === endBone.id ? { ...b, poseRotation: desiredDelta } : b));
  }

  // Only do 2-bone IK if parent isn't the central torso root with >1 child branching from it
  const parentChildCount = bones.filter((b) => b.parentId === parentBone.id).length;
  if (parentChildCount > 1) {
    const desiredWorld = Math.atan2(targetY - endT.worldStartY, targetX - endT.worldStartX);
    const parentDelta = parentT.deltaAngle;
    const localRot = wrapAngleRad(desiredWorld - endBone.bindAngle - parentDelta);
    return bones.map((b) => (b.id === endBone.id ? { ...b, poseRotation: localRot } : b));
  }

  // Determine natural bend direction from bind/current elbow orientation
  const cross =
    (endT.worldStartX - parentT.worldStartX) * (endT.worldEndY - parentT.worldStartY) -
    (endT.worldStartY - parentT.worldStartY) * (endT.worldEndX - parentT.worldStartX);
  const bendSign: 1 | -1 = cross >= 0 ? -1 : 1;

  const solved = solveTwoBoneIK(
    parentT.worldStartX,
    parentT.worldStartY,
    parentBone.length,
    endBone.length,
    targetX,
    targetY,
    bendSign,
  );

  const grandParentT = parentBone.parentId ? tMap.get(parentBone.parentId) : undefined;
  const gpDelta = grandParentT ? grandParentT.deltaAngle : 0;

  const parentLocalRot = wrapAngleRad(solved.angle1 - parentBone.bindAngle - gpDelta);
  const parentNewDelta = gpDelta + parentLocalRot;
  const endLocalRot = wrapAngleRad(solved.angle2 - endBone.bindAngle - parentNewDelta);

  return bones.map((b) => {
    if (b.id === parentBone.id) return { ...b, poseRotation: parentLocalRot };
    if (b.id === endBone.id) return { ...b, poseRotation: endLocalRot };
    return b;
  });
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

/**
 * Computes smooth automatic capsule-distance skinning weights over a (cols+1)x(rows+1) lattice.
 * Weights are strictly normalized so every vertex sums to 1.0.
 */
export function computeDefaultBoneWeights(
  bones: RigBone[],
  boundsX: number,
  boundsY: number,
  boundsW: number,
  boundsH: number,
  cols = 16,
  rows = 16,
): RigMeshWeights {
  const boneCount = Math.max(1, bones.length);
  const vCols = cols + 1;
  const vRows = rows + 1;
  const values = new Array<number>(vCols * vRows * boneCount).fill(0);

  if (bones.length === 0) {
    return { cols, rows, boundsX, boundsY, boundsW, boundsH, values };
  }

  const transforms = computeWorldBoneTransforms(bones);
  const eps = Math.max(16, Math.min(boundsW, boundsH) * 0.04);
  const epsSq = eps * eps;

  for (let r = 0; r < vRows; r++) {
    const py = boundsY + (r / rows) * boundsH;
    for (let c = 0; c < vCols; c++) {
      const px = boundsX + (c / cols) * boundsW;
      const vIdx = r * vCols + c;
      const base = vIdx * boneCount;

      let sum = 0;
      for (let b = 0; b < boneCount; b++) {
        const bt = transforms[b];
        const d2 = pointToSegmentDistSq(px, py, bt.bindStartX, bt.bindStartY, bt.bindEndX, bt.bindEndY);
        // Smooth inverse-distance-cubed falloff gives clean localized limb bends without rigid seams
        const w = 1 / Math.pow(d2 + epsSq, 1.8);
        values[base + b] = w;
        sum += w;
      }
      if (sum > 0) {
        for (let b = 0; b < boneCount; b++) {
          values[base + b] /= sum;
        }
      } else {
        values[base] = 1;
      }
    }
  }

  return { cols, rows, boundsX, boundsY, boundsW, boundsH, values };
}

/**
 * Interactive Weight Painter: paints, erases, or smooths influence for a selected bone
 * with automatic vertex normalization across all bones.
 */
export function paintBoneWeight(
  weights: RigMeshWeights,
  boneCount: number,
  boneIndex: number,
  docX: number,
  docY: number,
  brushRadiusPx: number,
  strength: number,
  mode: RigWeightPaintMode = 'add',
): RigMeshWeights {
  if (boneCount <= 0 || boneIndex < 0 || boneIndex >= boneCount) return weights;

  const { cols, rows, boundsX, boundsY, boundsW, boundsH } = weights;
  const vCols = cols + 1;
  const vRows = rows + 1;
  const nextValues = [...weights.values];
  const r2 = Math.max(1, brushRadiusPx * brushRadiusPx);
  const s = Math.max(0.02, Math.min(1, strength));

  for (let row = 0; row < vRows; row++) {
    const vy = boundsY + (row / rows) * boundsH;
    for (let col = 0; col < vCols; col++) {
      const vx = boundsX + (col / cols) * boundsW;
      const d2 = (vx - docX) * (vx - docX) + (vy - docY) * (vy - docY);
      if (d2 > r2) continue;

      const falloff = Math.pow(1 - Math.sqrt(d2) / Math.max(1, brushRadiusPx), 1.5);
      const eff = s * falloff;
      const vIdx = row * vCols + col;
      const base = vIdx * boneCount;

      if (mode === 'smooth') {
        // Average target bone weight with 4-connected mesh neighbors
        let avg = 0;
        let cnt = 0;
        const neighbors = [
          [col - 1, row],
          [col + 1, row],
          [col, row - 1],
          [col, row + 1],
        ];
        for (const [nc, nr] of neighbors) {
          if (nc >= 0 && nc < vCols && nr >= 0 && nr < vRows) {
            avg += weights.values[(nr * vCols + nc) * boneCount + boneIndex];
            cnt++;
          }
        }
        if (cnt > 0) {
          const targetW = avg / cnt;
          nextValues[base + boneIndex] =
            weights.values[base + boneIndex] * (1 - eff) + targetW * eff;
        }
      } else if (mode === 'add') {
        const cur = nextValues[base + boneIndex];
        nextValues[base + boneIndex] = Math.min(1, cur + (1 - cur) * eff);
      } else {
        const cur = nextValues[base + boneIndex];
        nextValues[base + boneIndex] = Math.max(0, cur * (1 - eff));
      }

      // Auto-normalize vertex weights so sum across all bones == 1.0
      const targetVal = Math.max(0, Math.min(1, nextValues[base + boneIndex]));
      let otherSum = 0;
      for (let b = 0; b < boneCount; b++) {
        if (b !== boneIndex) otherSum += nextValues[base + b];
      }
      const remain = Math.max(0, 1 - targetVal);
      if (otherSum > 1e-6) {
        const scale = remain / otherSum;
        for (let b = 0; b < boneCount; b++) {
          if (b !== boneIndex) nextValues[base + b] *= scale;
        }
      } else if (boneCount > 1 && remain > 1e-6) {
        const share = remain / (boneCount - 1);
        for (let b = 0; b < boneCount; b++) {
          if (b !== boneIndex) nextValues[base + b] = share;
        }
      }
      nextValues[base + boneIndex] = targetVal;
    }
  }

  return { ...weights, values: nextValues };
}

/**
 * Classic Blender/Maya Weight Paint Heatmap LUT:
 * 0.0 (Dark Blue) -> 0.25 (Cyan) -> 0.5 (Green) -> 0.75 (Yellow) -> 1.0 (Crimson Red)
 */
export function weightToHeatmapRgb(weight: number): [number, number, number] {
  const w = Math.max(0, Math.min(1, weight));
  if (w < 0.25) {
    const t = w / 0.25;
    return [18, Math.round(64 + t * 180), Math.round(180 + t * 75)];
  }
  if (w < 0.5) {
    const t = (w - 0.25) / 0.25;
    return [Math.round(18 + t * 20), Math.round(244 - t * 24), Math.round(255 - t * 195)];
  }
  if (w < 0.75) {
    const t = (w - 0.5) / 0.25;
    return [Math.round(38 + t * 212), Math.round(220 - t * 12), Math.round(60 - t * 40)];
  }
  const t = (w - 0.75) / 0.25;
  return [250, Math.round(208 - t * 172), Math.round(20 + t * 20)];
}

/**
 * Deforms an RGBA image buffer using Linear Blend Skinning (LBS) over the rig's
 * triangulated mesh lattice. Pure zero-DOM, bilinearly sampled, deterministic.
 */
export function deformImageWithSkeletonLBS(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  rig: RigSkeleton,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const { bones, weights } = rig;
  if (bones.length === 0) {
    out.set(srcRgba);
    return out;
  }

  const transforms = computeWorldBoneTransforms(bones);
  const boneCount = bones.length;
  const { cols, rows, boundsX, boundsY, boundsW, boundsH, values } = weights;
  const vCols = cols + 1;
  const vRows = rows + 1;

  // Precompute per-bone rigid transform cosines/sines
  const cosB = new Float32Array(boneCount);
  const sinB = new Float32Array(boneCount);
  for (let b = 0; b < boneCount; b++) {
    cosB[b] = Math.cos(transforms[b].deltaAngle);
    sinB[b] = Math.sin(transforms[b].deltaAngle);
  }

  // Compute bind & deformed positions for every mesh vertex
  const bindX = new Float32Array(vCols * vRows);
  const bindY = new Float32Array(vCols * vRows);
  const defX = new Float32Array(vCols * vRows);
  const defY = new Float32Array(vCols * vRows);

  for (let r = 0; r < vRows; r++) {
    const py = boundsY + (r / rows) * boundsH;
    for (let c = 0; c < vCols; c++) {
      const px = boundsX + (c / cols) * boundsW;
      const vIdx = r * vCols + c;
      bindX[vIdx] = px;
      bindY[vIdx] = py;

      const base = vIdx * boneCount;
      let dxAcc = 0;
      let dyAcc = 0;
      let wAcc = 0;
      for (let b = 0; b < boneCount; b++) {
        const w = values[base + b] ?? 0;
        if (w <= 1e-5) continue;
        const bt = transforms[b];
        const rx = px - bt.bindStartX;
        const ry = py - bt.bindStartY;
        const tx = bt.worldStartX + rx * cosB[b] - ry * sinB[b];
        const ty = bt.worldStartY + rx * sinB[b] + ry * cosB[b];
        dxAcc += tx * w;
        dyAcc += ty * w;
        wAcc += w;
      }
      if (wAcc > 1e-5) {
        defX[vIdx] = dxAcc / wAcc;
        defY[vIdx] = dyAcc / wAcc;
      } else {
        defX[vIdx] = px;
        defY[vIdx] = py;
      }
    }
  }

  // Helper to rasterize one deformed triangle using barycentric inverse mapping -> bilinear sample
  const rasterizeTri = (i0: number, i1: number, i2: number) => {
    const x0 = defX[i0];
    const y0 = defY[i0];
    const x1 = defX[i1];
    const y1 = defY[i1];
    const x2 = defX[i2];
    const y2 = defY[i2];

    const u0 = bindX[i0];
    const v0 = bindY[i0];
    const u1 = bindX[i1];
    const v1 = bindY[i1];
    const u2 = bindX[i2];
    const v2 = bindY[i2];

    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1, y2)));

    const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(denom) < 1e-5) return;
    const invDenom = 1 / denom;

    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) * invDenom;
        if (w0 < -0.002) continue;
        const w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) * invDenom;
        if (w1 < -0.002) continue;
        const w2 = 1 - w0 - w1;
        if (w2 < -0.002) continue;

        const sx = w0 * u0 + w1 * u1 + w2 * u2;
        const sy = w0 * v0 + w1 * v1 + w2 * v2;
        if (sx < 0 || sy < 0 || sx >= width - 1 || sy >= height - 1) continue;

        const sx0 = Math.floor(sx);
        const sy0 = Math.floor(sy);
        const fx = sx - sx0;
        const fy = sy - sy0;
        const o00 = (sy0 * width + sx0) * 4;
        const o10 = o00 + 4;
        const o01 = o00 + width * 4;
        const o11 = o01 + 4;

        const a00 = srcRgba[o00 + 3];
        const a10 = srcRgba[o10 + 3];
        const a01 = srcRgba[o01 + 3];
        const a11 = srcRgba[o11 + 3];
        if ((a00 | a10 | a01 | a11) === 0) continue;

        const k00 = (1 - fx) * (1 - fy);
        const k10 = fx * (1 - fy);
        const k01 = (1 - fx) * fy;
        const k11 = fx * fy;

        const a = a00 * k00 + a10 * k10 + a01 * k01 + a11 * k11;
        if (a <= 0.5) continue;

        const dst = (y * width + x) * 4;
        // Prefer higher-alpha overlap when limbs fold over themselves
        if (a < out[dst + 3]) continue;

        out[dst] = Math.round(srcRgba[o00] * k00 + srcRgba[o10] * k10 + srcRgba[o01] * k01 + srcRgba[o11] * k11);
        out[dst + 1] = Math.round(srcRgba[o00 + 1] * k00 + srcRgba[o10 + 1] * k10 + srcRgba[o01 + 1] * k01 + srcRgba[o11 + 1] * k11);
        out[dst + 2] = Math.round(srcRgba[o00 + 2] * k00 + srcRgba[o10 + 2] * k10 + srcRgba[o01 + 2] * k01 + srcRgba[o11 + 2] * k11);
        out[dst + 3] = Math.round(a);
      }
    }
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tl = r * vCols + c;
      const tr = tl + 1;
      const bl = tl + vCols;
      const br = bl + 1;
      rasterizeTri(tl, tr, br);
      rasterizeTri(tl, br, bl);
    }
  }

  return out;
}

/**
 * Resets all bone pose rotations and root offsets back to bind pose (0).
 */
export function resetRigPose(bones: RigBone[]): RigBone[] {
  return bones.map((b) => ({ ...b, poseRotation: 0, poseOffsetX: 0, poseOffsetY: 0 }));
}

/**
 * Smooth shortest-arc pose interpolation between pose A and pose B (t in 0..1)
 * for automatic pose-to-pose in-between animation frame generation!
 */
export function interpolateRigPoses(bonesA: RigBone[], bonesB: RigBone[], t: number): RigBone[] {
  const clamped = Math.max(0, Math.min(1, t));
  // Smooth ease-in-out curve for natural animation timing
  const s = clamped * clamped * (3 - 2 * clamped);
  const mapB = new Map(bonesB.map((b) => [b.id, b]));
  return bonesA.map((ba) => {
    const bb = mapB.get(ba.id);
    if (!bb) return { ...ba };
    const diffRot = wrapAngleRad(bb.poseRotation - ba.poseRotation);
    return {
      ...ba,
      poseRotation: ba.poseRotation + diffRot * s,
      poseOffsetX: ba.poseOffsetX + (bb.poseOffsetX - ba.poseOffsetX) * s,
      poseOffsetY: ba.poseOffsetY + (bb.poseOffsetY - ba.poseOffsetY) * s,
    };
  });
}

/**
 * Exports a Spine / DragonBones-compatible 2D Skeletal Rig JSON document.
 */
export function serializeRigToJson(
  rig: RigSkeleton,
  docName: string,
  docWidth: number,
  docHeight: number,
): string {
  const payload = {
    format: 'shoal-2d-rig',
    version: '1.0',
    compatibleWith: ['Shoal Studio', 'Spine-Style 2D', 'Godot Skeleton2D', 'Unity 2D Animation'],
    skeleton: {
      name: docName,
      width: docWidth,
      height: docHeight,
      template: rig.template,
      boneCount: rig.bones.length,
    },
    bones: rig.bones.map((b) => ({
      id: b.id,
      name: b.name,
      parent: b.parentId,
      x: Number(b.bindX.toFixed(2)),
      y: Number(b.bindY.toFixed(2)),
      length: Number(b.length.toFixed(2)),
      bindAngleDeg: Number(((b.bindAngle * 180) / Math.PI).toFixed(2)),
      poseRotationDeg: Number(((b.poseRotation * 180) / Math.PI).toFixed(2)),
      poseOffsetX: Number(b.poseOffsetX.toFixed(2)),
      poseOffsetY: Number(b.poseOffsetY.toFixed(2)),
      color: b.color,
    })),
    meshWeights: rig.weights,
    keyframes: rig.keyframes,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses an imported .rig.json file back into a live RigSkeleton bound to layerId.
 */
export function parseRigFromJson(rawText: string, layerId: string): RigSkeleton | null {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || !Array.isArray(parsed.bones) || parsed.bones.length === 0) return null;
    const bones: RigBone[] = parsed.bones.map((b: Record<string, unknown>, idx: number) => ({
      id: typeof b.id === 'string' && b.id ? b.id : `bone_${idx}`,
      name: typeof b.name === 'string' && b.name ? b.name : `Bone ${idx + 1}`,
      parentId: typeof b.parent === 'string' ? b.parent : typeof b.parentId === 'string' ? b.parentId : null,
      bindX: Number(b.x ?? b.bindX ?? 100),
      bindY: Number(b.y ?? b.bindY ?? 100),
      length: Math.max(8, Number(b.length ?? 60)),
      bindAngle:
        typeof b.bindAngleDeg === 'number'
          ? (b.bindAngleDeg * Math.PI) / 180
          : Number(b.bindAngle ?? 0),
      poseRotation:
        typeof b.poseRotationDeg === 'number'
          ? (b.poseRotationDeg * Math.PI) / 180
          : Number(b.poseRotation ?? 0),
      poseOffsetX: Number(b.poseOffsetX ?? 0),
      poseOffsetY: Number(b.poseOffsetY ?? 0),
      color: typeof b.color === 'string' ? b.color : BONE_PALETTE[idx % BONE_PALETTE.length],
    }));

    const template: RigTemplateId =
      parsed.skeleton?.template === 'quadruped' || parsed.skeleton?.template === 'chain'
        ? parsed.skeleton.template
        : 'biped';

    const w = parsed.meshWeights;
    const expectedLen =
      w && typeof w.cols === 'number' && typeof w.rows === 'number'
        ? (w.cols + 1) * (w.rows + 1) * bones.length
        : -1;

    const weights: RigMeshWeights =
      w && Array.isArray(w.values) && w.values.length === expectedLen
        ? {
            cols: w.cols,
            rows: w.rows,
            boundsX: Number(w.boundsX ?? 0),
            boundsY: Number(w.boundsY ?? 0),
            boundsW: Math.max(16, Number(w.boundsW ?? 256)),
            boundsH: Math.max(16, Number(w.boundsH ?? 256)),
            values: w.values.map((v: unknown) => Number(v) || 0),
          }
        : computeDefaultBoneWeights(
            bones,
            0,
            0,
            Math.max(64, Number(parsed.skeleton?.width ?? 512)),
            Math.max(64, Number(parsed.skeleton?.height ?? 512)),
          );

    return {
      id: `rig_${Date.now().toString(36)}`,
      layerId,
      template,
      bones,
      weights,
      keyframes: Array.isArray(parsed.keyframes) ? parsed.keyframes : [],
    };
  } catch {
    return null;
  }
}
