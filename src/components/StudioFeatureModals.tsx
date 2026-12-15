import React, { useState } from 'react';
import { Circle, Play, Plus, Square, Trash2, X } from 'lucide-react';
import type { StudioActionMacro, StudioActionStep } from '../types/editor';
import type { GuideLayoutSpec } from '../engine/documentTabs';

/* ─────────────────────────── 1. New Guide Layout Modal ─────────────────────────── */
interface NewGuideLayoutModalProps {
  docWidth: number;
  docHeight: number;
  onApply: (spec: GuideLayoutSpec, clearExisting: boolean) => void;
  onClose: () => void;
}

export const NewGuideLayoutModal: React.FC<NewGuideLayoutModalProps> = ({
  docWidth,
  docHeight,
  onApply,
  onClose,
}) => {
  const [columns, setColumns] = useState(3);
  const [rows, setRows] = useState(3);
  const [columnGutter, setColumnGutter] = useState(0);
  const [rowGutter, setRowGutter] = useState(0);
  const [marginTop, setMarginTop] = useState(0);
  const [marginBottom, setMarginBottom] = useState(0);
  const [marginLeft, setMarginLeft] = useState(0);
  const [marginRight, setMarginRight] = useState(0);
  const [clearExisting, setClearExisting] = useState(true);

  const applyPreset = (p: 'thirds' | 'web12' | 'poster' | 'quad') => {
    if (p === 'thirds') {
      setColumns(3); setRows(3); setColumnGutter(0); setRowGutter(0);
      setMarginTop(0); setMarginBottom(0); setMarginLeft(0); setMarginRight(0);
    } else if (p === 'web12') {
      setColumns(12); setRows(0); setColumnGutter(20); setRowGutter(0);
      setMarginTop(40); setMarginBottom(40); setMarginLeft(64); setMarginRight(64);
    } else if (p === 'poster') {
      setColumns(2); setRows(2); setColumnGutter(24); setRowGutter(24);
      setMarginTop(48); setMarginBottom(48); setMarginLeft(48); setMarginRight(48);
    } else {
      setColumns(4); setRows(4); setColumnGutter(16); setRowGutter(16);
      setMarginTop(24); setMarginBottom(24); setMarginLeft(24); setMarginRight(24);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="New Guide Layout" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <h2 className="font-semibold text-[var(--ps-text)]">New Guide Layout ({docWidth} × {docHeight}px)</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'thirds', label: 'Rule of Thirds (3×3)' },
              { id: 'web12', label: '12-Col Web Grid' },
              { id: 'poster', label: 'Poster Safe Margin' },
              { id: 'quad', label: '4×4 Editorial' },
            ].map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => applyPreset(pr.id as 'thirds' | 'web12' | 'poster' | 'quad')}
                className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[10.5px] cursor-pointer"
              >
                {pr.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[10.5px] text-[var(--ps-text-muted)]">Columns</span>
              <input type="number" min={0} max={24} value={columns} onChange={(e) => setColumns(Math.max(0, Number(e.target.value) || 0))} className="w-full px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num" />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[var(--ps-text-muted)]">Column Gutter (px)</span>
              <input type="number" min={0} max={200} value={columnGutter} onChange={(e) => setColumnGutter(Math.max(0, Number(e.target.value) || 0))} className="w-full px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num" />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[var(--ps-text-muted)]">Rows</span>
              <input type="number" min={0} max={24} value={rows} onChange={(e) => setRows(Math.max(0, Number(e.target.value) || 0))} className="w-full px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num" />
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] text-[var(--ps-text-muted)]">Row Gutter (px)</span>
              <input type="number" min={0} max={200} value={rowGutter} onChange={(e) => setRowGutter(Math.max(0, Number(e.target.value) || 0))} className="w-full px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num" />
            </label>
          </div>

          <div className="pt-1 border-t border-[var(--ps-border-subtle)]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-text-muted)] mb-1.5">Margins (px)</div>
            <div className="grid grid-cols-4 gap-2">
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--ps-text-muted)]">Top</span>
                <input type="number" min={0} value={marginTop} onChange={(e) => setMarginTop(Math.max(0, Number(e.target.value) || 0))} className="w-full px-1.5 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num" />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--ps-text-muted)]">Bottom</span>
                <input type="number" min={0} value={marginBottom} onChange={(e) => setMarginBottom(Math.max(0, Number(e.target.value) || 0))} className="w-full px-1.5 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num" />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--ps-text-muted)]">Left</span>
                <input type="number" min={0} value={marginLeft} onChange={(e) => setMarginLeft(Math.max(0, Number(e.target.value) || 0))} className="w-full px-1.5 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num" />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-[var(--ps-text-muted)]">Right</span>
                <input type="number" min={0} value={marginRight} onChange={(e) => setMarginRight(Math.max(0, Number(e.target.value) || 0))} className="w-full px-1.5 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num" />
              </label>
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input type="checkbox" checked={clearExisting} onChange={(e) => setClearExisting(e.target.checked)} />
            <span>Clear Existing Guides</span>
          </label>
        </div>

        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApply({ columns, rows, columnGutter, rowGutter, marginTop, marginBottom, marginLeft, marginRight }, clearExisting)}
            className="px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
          >
            Create Guide Layout
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────── 2. Select > Modify Modal ─────────────────────────── */
export type SelectModifyOp = 'expand' | 'contract' | 'feather' | 'border';

interface SelectModifyModalProps {
  initialOp?: SelectModifyOp;
  onApply: (op: SelectModifyOp, radius: number) => void;
  onClose: () => void;
}

export const SelectModifyModal: React.FC<SelectModifyModalProps> = ({
  initialOp = 'expand',
  onApply,
  onClose,
}) => {
  const [op, setOp] = useState<SelectModifyOp>(initialOp);
  const [radius, setRadius] = useState(initialOp === 'feather' ? 10 : 6);

  return (
    <div role="dialog" aria-modal="true" aria-label="Modify Selection" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <h2 className="font-semibold text-[var(--ps-text)]">Modify Selection</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-4 gap-1">
            {(['expand', 'contract', 'feather', 'border'] as SelectModifyOp[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setOp(mode)}
                className={`py-1.5 rounded capitalize font-medium cursor-pointer border ${
                  op === mode
                    ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                    : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] border-[var(--ps-border-subtle)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--ps-text-muted)]">
                {op === 'feather' ? 'Feather Radius' : op === 'border' ? 'Border Width' : `${op === 'expand' ? 'Expand' : 'Contract'} By`}
              </span>
              <span className="font-mono-num">{radius}px</span>
            </div>
            <input
              type="range"
              min={1}
              max={64}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="w-full ps-slider"
            />
          </label>
        </div>

        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApply(op, radius)}
            className="px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────── 3. Match Color Modal ─────────────────────────── */
export interface MatchColorSourceOption {
  id: string;
  label: string;
  canvas: HTMLCanvasElement;
}

interface MatchColorModalProps {
  sources: MatchColorSourceOption[];
  onApply: (sourceCanvas: HTMLCanvasElement, opts: { luminance: number; colorIntensity: number; fade: number }) => void;
  onClose: () => void;
}

export const MatchColorModal: React.FC<MatchColorModalProps> = ({ sources, onApply, onClose }) => {
  const [sourceId, setSourceId] = useState(sources[0]?.id || '');
  const [luminance, setLuminance] = useState(100);
  const [colorIntensity, setColorIntensity] = useState(100);
  const [fade, setFade] = useState(0);

  const selected = sources.find((s) => s.id === sourceId) || sources[0];

  return (
    <div role="dialog" aria-modal="true" aria-label="Match Color" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <h2 className="font-semibold text-[var(--ps-text)]">Match Color</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--ps-text-muted)]">Source Document / Layer Palette</span>
            <select
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className="w-full px-2 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[var(--ps-text)]"
            >
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--ps-text-muted)]">Luminance</span>
              <span className="font-mono-num">{luminance}%</span>
            </div>
            <input type="range" min={25} max={180} value={luminance} onChange={(e) => setLuminance(Number(e.target.value))} className="w-full ps-slider" />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--ps-text-muted)]">Color Intensity</span>
              <span className="font-mono-num">{colorIntensity}%</span>
            </div>
            <input type="range" min={0} max={200} value={colorIntensity} onChange={(e) => setColorIntensity(Number(e.target.value))} className="w-full ps-slider" />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--ps-text-muted)]">Fade</span>
              <span className="font-mono-num">{fade}%</span>
            </div>
            <input type="range" min={0} max={100} value={fade} onChange={(e) => setFade(Number(e.target.value))} className="w-full ps-slider" />
          </label>
        </div>

        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer">
            Cancel
          </button>
          <button
            type="button"
            disabled={!selected}
            onClick={() => selected && onApply(selected.canvas, { luminance, colorIntensity, fade })}
            className="px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer disabled:opacity-40"
          >
            Match Color
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────── 4. Photoshop Actions Recorder & Player Modal ─────────────────────────── */
export const BUILTIN_STUDIO_ACTIONS: StudioActionMacro[] = [
  {
    id: 'builtin-crisp-editorial',
    name: 'Crisp Editorial Pop (Auto Tone + Sharpen)',
    createdAt: 'Built-in',
    steps: [
      { id: 's1', label: 'Auto Tone', command: 'auto-tone' },
      { id: 's2', label: 'Unsharp Mask (110%)', command: 'filter', payload: { type: 'sharpen', amount: 110, radius: 2, threshold: 4 } },
    ],
  },
  {
    id: 'builtin-dramatic-bw',
    name: 'Dramatic Film B&W + Grain',
    createdAt: 'Built-in',
    steps: [
      { id: 's1', label: 'Black & White High Contrast', command: 'filter', payload: { type: 'black-and-white', bwReds: 110, bwYellows: 85, bwGreens: 15, bwCyans: -20, bwBlues: -40, bwMagentas: 50 } },
      { id: 's2', label: 'Monochrome Grain (14%)', command: 'filter', payload: { type: 'noise', amount: 14, monochrome: true } },
    ],
  },
  {
    id: 'builtin-vintage-vignette',
    name: 'Warm Studio Vignette + Shadows Lift',
    createdAt: 'Built-in',
    steps: [
      { id: 's1', label: 'Shadows/Highlights', command: 'filter', payload: { type: 'shadows-highlights', shShadows: 32, shHighlights: 24, shMidtoneContrast: 10 } },
      { id: 's2', label: 'Lens Vignette', command: 'filter', payload: { type: 'vignette', strength: 42, radius: 8 } },
    ],
  },
];

interface ActionsManagerModalProps {
  actions: StudioActionMacro[];
  isRecording: boolean;
  recordingSteps: StudioActionStep[];
  onStartRecording: () => void;
  onStopAndSaveRecording: (name: string) => void;
  onCancelRecording: () => void;
  onRunAction: (action: StudioActionMacro) => void;
  onDeleteAction: (id: string) => void;
  onClose: () => void;
}

export const ActionsManagerModal: React.FC<ActionsManagerModalProps> = ({
  actions,
  isRecording,
  recordingSteps,
  onStartRecording,
  onStopAndSaveRecording,
  onCancelRecording,
  onRunAction,
  onDeleteAction,
  onClose,
}) => {
  const [newName, setNewName] = useState('My Custom Action');

  return (
    <div role="dialog" aria-modal="true" aria-label="Actions Macro Recorder" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-[var(--ps-text)]">Actions (Macro Recorder &amp; Player)</h2>
            {isRecording && <span className="text-[10px] font-semibold text-rose-400">● Recording ({recordingSteps.length} steps)</span>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Recorder Bar */}
          <div className="p-2.5 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
            {!isRecording ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--ps-text-muted)]">
                  Record filters, Auto Tone/Color, Invert, Clouds, or Desaturate into a reusable 1-click macro.
                </span>
                <button
                  type="button"
                  onClick={onStartRecording}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0 cursor-pointer"
                >
                  <Circle className="w-3 h-3 fill-current" /> Record
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Action name..."
                    className="flex-1 px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)]"
                  />
                  <button
                    type="button"
                    onClick={() => onStopAndSaveRecording(newName.trim() || 'Recorded Action')}
                    disabled={recordingSteps.length === 0}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer disabled:opacity-40"
                  >
                    <Square className="w-3 h-3 fill-current" /> Save ({recordingSteps.length})
                  </button>
                  <button
                    type="button"
                    onClick={onCancelRecording}
                    className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
                <div className="text-[10.5px] text-[var(--ps-text-muted)]">
                  {recordingSteps.length === 0
                    ? 'Close this window while recording, run any Filters or Image Adjustments, then reopen Actions to Save.'
                    : `Recorded: ${recordingSteps.map((s) => s.label).join(' → ')}`}
                </div>
              </div>
            )}
          </div>

          {/* Action List */}
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {actions.map((act) => {
              const isBuiltin = act.id.startsWith('builtin-');
              return (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--ps-text)] truncate">{act.name}</div>
                    <div className="text-[10px] text-[var(--ps-text-muted)] truncate">
                      {act.steps.map((s) => s.label).join(' → ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRunAction(act)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" /> Play
                    </button>
                    {!isBuiltin && (
                      <button
                        type="button"
                        aria-label={`Delete action ${act.name}`}
                        onClick={() => onDeleteAction(act.id)}
                        className="p-1.5 rounded bg-[var(--ps-bg-app)] hover:bg-rose-600/80 text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {actions.length === 0 && (
              <div className="text-center py-6 text-[var(--ps-text-muted)] flex flex-col items-center gap-1">
                <Plus className="w-4 h-4 opacity-50" />
                <span>No actions yet.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
