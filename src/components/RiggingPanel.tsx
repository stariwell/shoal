import React from 'react';
import {
  Bone,
  Check,
  Download,
  GitBranch,
  KeyRound,
  Layers,
  Move,
  Paintbrush,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  RigSkeleton,
  RigTemplateId,
  RigToolMode,
  RigWeightPaintMode,
} from '../types/editor';

export interface RiggingPanelProps {
  rig: RigSkeleton | null;
  rigMode: RigToolMode;
  selectedBoneId: string | null;
  weightBrushRadius: number;
  weightBrushStrength: number;
  weightPaintMode: RigWeightPaintMode;
  showWeightHeatmap: boolean;
  tweenSteps: number;
  onChangeRigMode: (mode: RigToolMode) => void;
  onSelectBone: (boneId: string) => void;
  onChangeWeightBrushRadius: (radius: number) => void;
  onChangeWeightBrushStrength: (strength: number) => void;
  onChangeWeightPaintMode: (mode: RigWeightPaintMode) => void;
  onToggleWeightHeatmap: () => void;
  onChangeTweenSteps: (steps: number) => void;
  onAutoRig: (template: RigTemplateId) => void;
  onResetPose: () => void;
  onResetWeights: () => void;
  onDeleteSelectedBone: () => void;
  onClearRig: () => void;
  onRecordKeyframe: () => void;
  onBakePoseToFrame: () => void;
  onGenerateInBetweens: () => void;
  onExportRigJson: () => void;
  onImportRigJson: () => void;
  onCommitRigToActiveLayer: () => void;
}

export const RiggingPanel: React.FC<RiggingPanelProps> = ({
  rig,
  rigMode,
  selectedBoneId,
  weightBrushRadius,
  weightBrushStrength,
  weightPaintMode,
  showWeightHeatmap,
  tweenSteps,
  onChangeRigMode,
  onSelectBone,
  onChangeWeightBrushRadius,
  onChangeWeightBrushStrength,
  onChangeWeightPaintMode,
  onToggleWeightHeatmap,
  onChangeTweenSteps,
  onAutoRig,
  onResetPose,
  onResetWeights,
  onDeleteSelectedBone,
  onClearRig,
  onRecordKeyframe,
  onBakePoseToFrame,
  onGenerateInBetweens,
  onExportRigJson,
  onImportRigJson,
  onCommitRigToActiveLayer,
}) => {
  const selectedBone = rig?.bones.find((b) => b.id === selectedBoneId) ?? rig?.bones[0] ?? null;

  return (
    <div data-testid="rigging-panel" className="p-2.5 space-y-3 text-[11px] select-none">
      {/* Header + Quick Auto-Rig */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[var(--ps-text)] flex items-center gap-1.5">
            <Bone className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" />
            2D Auto-Rigger &amp; Weights
          </span>
          {rig && (
            <span className="font-mono-num text-[10px] text-[var(--ps-text-muted)]">
              {rig.bones.length} bones
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1">
          {(
            [
              { id: 'biped', label: 'Biped' },
              { id: 'quadruped', label: 'Quadruped' },
              { id: 'chain', label: 'Chain / Tail' },
            ] as const
          ).map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              data-testid={`auto-rig-${tpl.id}-btn`}
              onClick={() => onAutoRig(tpl.id)}
              className="px-2 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-medium text-[10.5px] cursor-pointer transition-colors"
            >
              Auto {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {!rig ? (
        <div className="p-3 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] space-y-2 text-[10.5px] text-[var(--ps-text-muted)]">
          <p className="leading-relaxed">
            Paint or import a character on the active layer, then click <strong className="text-[var(--ps-text)]">Auto Biped</strong>,{' '}
            <strong className="text-[var(--ps-text)]">Quadruped</strong>, or <strong className="text-[var(--ps-text)]">Chain</strong> to fit a 2D skeleton automatically.
          </p>
          <button
            type="button"
            onClick={onImportRigJson}
            className="w-full py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import .rig.json Skeleton</span>
          </button>
        </div>
      ) : (
        <>
          {/* Interactive Rig Mode Switcher */}
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-[var(--ps-text-dim)] font-semibold">
              Rigging Tool Mode
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { id: 'ik', label: 'IK Limb Drag', icon: Move },
                  { id: 'pose', label: 'FK Rotate', icon: RotateCcw },
                  { id: 'weight-paint', label: 'Weight Paint', icon: Paintbrush },
                  { id: 'add-bone', label: 'Add Bone', icon: Plus },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`rig-mode-${id}`}
                  aria-pressed={rigMode === id}
                  onClick={() => onChangeRigMode(id)}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded border text-[10.5px] font-medium cursor-pointer transition-colors ${
                    rigMode === id
                      ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent-bright)] text-[var(--ps-text)]'
                      : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Weight Painter Controls (shown when Weight Paint active or heatmap enabled) */}
          {(rigMode === 'weight-paint' || showWeightHeatmap) && (
            <div
              data-testid="weight-painter-controls"
              className="p-2 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[10.5px] text-[var(--ps-text)]">
                  Weight Painter
                </span>
                <label className="flex items-center gap-1 text-[10px] text-[var(--ps-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showWeightHeatmap}
                    onChange={onToggleWeightHeatmap}
                  />
                  <span>Heatmap</span>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(['add', 'subtract', 'smooth'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeWeightPaintMode(m)}
                    className={`py-1 rounded text-[10px] capitalize cursor-pointer ${
                      weightPaintMode === m
                        ? 'bg-[var(--ps-accent)] text-white font-semibold'
                        : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px] text-[var(--ps-text-muted)]">
                  <span>Brush Radius</span>
                  <span className="font-mono-num">{weightBrushRadius}px</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={260}
                  value={weightBrushRadius}
                  onChange={(e) => onChangeWeightBrushRadius(Number(e.target.value))}
                  className="w-full ps-slider"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px] text-[var(--ps-text-muted)]">
                  <span>Strength</span>
                  <span className="font-mono-num">{Math.round(weightBrushStrength * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(weightBrushStrength * 100)}
                  onChange={(e) => onChangeWeightBrushStrength(Number(e.target.value) / 100)}
                  className="w-full ps-slider"
                />
              </label>

              {/* Heatmap Legend Strip */}
              <div className="space-y-0.5">
                <div
                  className="h-1.5 rounded-full w-full"
                  style={{
                    background:
                      'linear-gradient(90deg, #1240b4 0%, #12f4ff 25%, #26dc3c 50%, #fad014 75%, #fa2428 100%)',
                  }}
                />
                <div className="flex justify-between text-[9px] font-mono-num text-[var(--ps-text-dim)]">
                  <span>0%</span>
                  <span>50%</span>
                  <span>100% ({selectedBone?.name || 'Bone'})</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onResetWeights}
                className="w-full py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10px] cursor-pointer"
              >
                Recompute Auto Skin Weights
              </button>
            </div>
          )}

          {/* Pose -> Animation Frame & In-Between Actions */}
          <div className="p-2 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[var(--ps-text-dim)] font-semibold">
              Animate &amp; Keyframes
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="rig-bake-frame-btn"
                onClick={onBakePoseToFrame}
                className="px-2 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Layers className="w-3 h-3" />
                <span>Bake to Frame</span>
              </button>
              <button
                type="button"
                data-testid="rig-keyframe-btn"
                onClick={onRecordKeyframe}
                className="px-2 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] flex items-center justify-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3 h-3 text-amber-400" />
                <span>Save Key ({rig.keyframes.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-1 pt-0.5">
              <button
                type="button"
                data-testid="rig-tween-btn"
                onClick={onGenerateInBetweens}
                disabled={rig.keyframes.length < 2}
                title="Save at least 2 pose keyframes, then auto-generate smooth in-between frames"
                className="flex-1 px-2 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent-soft)] disabled:opacity-40 text-[var(--ps-text)] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-[var(--ps-accent-bright)]" />
                <span>Auto-Tween (+{tweenSteps})</span>
              </button>
              <select
                aria-label="In-between frame count"
                value={tweenSteps}
                onChange={(e) => onChangeTweenSteps(Number(e.target.value))}
                className="px-1.5 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num text-[10px]"
              >
                {[1, 2, 3, 4, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}f
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1 pt-0.5">
              <button
                type="button"
                onClick={onCommitRigToActiveLayer}
                className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-emerald-600/25 hover:text-emerald-300 flex items-center justify-center gap-1 text-[10px] cursor-pointer"
              >
                <Check className="w-3 h-3" />
                <span>Apply to Layer</span>
              </button>
              <button
                type="button"
                onClick={onResetPose}
                className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-center gap-1 text-[10px] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Pose</span>
              </button>
            </div>
          </div>

          {/* Bone Hierarchy List */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--ps-text-dim)] font-semibold">
              <span className="flex items-center gap-1">
                <GitBranch className="w-3 h-3" /> Bone Hierarchy
              </span>
              {selectedBone && rig.bones.length > 1 && (
                <button
                  type="button"
                  onClick={onDeleteSelectedBone}
                  title="Delete selected bone"
                  className="text-[var(--ps-text-muted)] hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="max-h-36 overflow-y-auto rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] divide-y divide-[var(--ps-border-subtle)]">
              {rig.bones.map((b) => {
                const isSelected = selectedBone?.id === b.id;
                const deg = Math.round((b.poseRotation * 180) / Math.PI);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelectBone(b.id)}
                    className={`w-full px-2 py-1 flex items-center justify-between text-left cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--ps-accent-soft)] text-[var(--ps-text)] font-medium'
                        : 'hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: b.color }}
                      />
                      <span className="truncate">{b.name}</span>
                    </span>
                    <span className="font-mono-num text-[9.5px] text-[var(--ps-text-dim)] shrink-0">
                      {deg >= 0 ? `+${deg}°` : `${deg}°`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rig I/O & Clear */}
          <div className="flex items-center gap-1 pt-1 border-t border-[var(--ps-border-subtle)]">
            <button
              type="button"
              onClick={onExportRigJson}
              className="flex-1 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-center gap-1 text-[10px] cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Export .rig.json</span>
            </button>
            <button
              type="button"
              onClick={onImportRigJson}
              className="flex-1 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-center gap-1 text-[10px] cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Import</span>
            </button>
            <button
              type="button"
              onClick={onClearRig}
              title="Remove Rig Overlay"
              className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-rose-600/25 text-[var(--ps-text-muted)] hover:text-rose-400 text-[10px] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </>
      )}
    </div>
  );
};
