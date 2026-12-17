import React, { useMemo, useState } from 'react';
import { Check, Layers, Sparkles, X } from 'lucide-react';
import type { CanvasPaperPresetId, CanvasPaperSettings } from '../types/editor';
import {
  CANVAS_PAPER_PRESETS,
  createDefaultCanvasPaperSettings,
  getCanvasPaperPreset,
  getPaperPreviewDataUrl,
} from '../engine/paperTextures';

interface PaperSurfaceModalProps {
  paper: CanvasPaperSettings;
  onChange: (next: CanvasPaperSettings) => void;
  onClose: () => void;
}

const PAPER_CATEGORIES = ['All', 'Watercolor', 'Fine Art Paper', 'Canvas & Linen', 'Specialty', 'Studio'] as const;

export const PaperSurfaceModal: React.FC<PaperSurfaceModalProps> = ({ paper, onChange, onClose }) => {
  const [category, setCategory] = useState<(typeof PAPER_CATEGORIES)[number]>('All');

  const previews = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of CANVAS_PAPER_PRESETS) {
      map[p.id] = getPaperPreviewDataUrl(p.id);
    }
    return map;
  }, []);

  const activePreset = getCanvasPaperPreset(paper.presetId);
  const filtered =
    category === 'All'
      ? CANVAS_PAPER_PRESETS
      : CANVAS_PAPER_PRESETS.filter((p) => p.category === category);

  const selectPreset = (id: CanvasPaperPresetId) => {
    const defaults = createDefaultCanvasPaperSettings(id);
    onChange({
      ...defaults,
      coupleWithBrushes: id === 'smooth-studio' ? false : paper.coupleWithBrushes || defaults.coupleWithBrushes,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Canvas Paper and Surface Texture Studio"
      data-testid="paper-surface-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3"
    >
      <div className="w-full max-w-3xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-lg shadow-2xl overflow-hidden max-h-[88vh] flex flex-col text-xs">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--ps-accent-bright)]" />
            <h2 className="font-semibold text-[var(--ps-text)]">Canvas Paper &amp; Surface Studio</h2>
            <span className="text-[10.5px] text-[var(--ps-text-muted)]">· {activePreset.name}</span>
          </div>
          <button
            type="button"
            aria-label="Close paper surface studio"
            onClick={onClose}
            className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          {/* Left: Tactile Artist Paper & Canvas Gallery */}
          <div className="md:col-span-7 p-3.5 overflow-y-auto space-y-3 border-b md:border-b-0 md:border-r border-[var(--ps-border)]">
            <div className="flex items-center gap-1 flex-wrap">
              {PAPER_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2 py-1 rounded text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'bg-[var(--ps-accent)] text-white'
                      : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {filtered.map((preset) => {
                const selected = preset.id === paper.presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectPreset(preset.id)}
                    className={`rounded-md border text-left overflow-hidden cursor-pointer transition-all ${
                      selected
                        ? 'border-[var(--ps-accent-bright)] ring-1 ring-[var(--ps-accent)] bg-[var(--ps-accent-soft)]'
                        : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)]'
                    }`}
                  >
                    <div className="relative h-14 w-full overflow-hidden border-b border-black/15">
                      {previews[preset.id] && (
                        <img
                          src={previews[preset.id]}
                          alt={`${preset.name} surface preview`}
                          className="w-full h-full object-cover"
                        />
                      )}
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[var(--ps-accent)] text-white flex items-center justify-center shadow">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                      <span className="absolute bottom-1 left-1.5 text-[9.5px] font-mono-num text-neutral-800/85 bg-white/70 px-1 rounded">
                        {preset.gsm}
                      </span>
                    </div>
                    <div className="p-2 space-y-0.5">
                      <div className="font-semibold text-[11px] text-[var(--ps-text)] truncate">{preset.name}</div>
                      <div className="text-[9.5px] text-[var(--ps-text-muted)] line-clamp-2 leading-snug">
                        {preset.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Non-Destructive Surface Tuning */}
          <div className="md:col-span-5 bg-[var(--ps-bg-app)] p-3.5 overflow-y-auto flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div>
                <div className="font-semibold text-[11.5px] text-[var(--ps-text)]">{activePreset.name}</div>
                <div className="text-[10.5px] text-[var(--ps-text-muted)] mt-0.5 leading-relaxed">
                  {activePreset.description}
                </div>
              </div>

              <div className="h-24 w-full rounded-md overflow-hidden border border-[var(--ps-border-subtle)] relative">
                {previews[activePreset.id] && (
                  <img
                    src={previews[activePreset.id]}
                    alt=""
                    className="w-full h-full object-cover"
                    style={{
                      transform: `scale(${Math.max(0.7, Math.min(2.2, paper.scale / 100))})`,
                    }}
                  />
                )}
              </div>

              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="text-[var(--ps-text-muted)]">Tooth Contrast / Grain Strength</span>
                    <span className="font-mono-num">{paper.strength}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={paper.presetId === 'smooth-studio'}
                    value={paper.strength}
                    onChange={(e) => onChange({ ...paper, strength: Number(e.target.value) })}
                    className="w-full ps-slider"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="text-[var(--ps-text-muted)]">Paper Grain Scale</span>
                    <span className="font-mono-num">{paper.scale}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={240}
                    disabled={paper.presetId === 'smooth-studio'}
                    value={paper.scale}
                    onChange={(e) => onChange({ ...paper, scale: Number(e.target.value) })}
                    className="w-full ps-slider"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="text-[var(--ps-text-muted)]">Raking Light Relief</span>
                    <span className="font-mono-num">{paper.reliefLight}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={paper.presetId === 'smooth-studio'}
                    value={paper.reliefLight}
                    onChange={(e) => onChange({ ...paper, reliefLight: Number(e.target.value) })}
                    className="w-full ps-slider"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="text-[var(--ps-text-muted)]">Archival Paper Tone Tint</span>
                    <span className="font-mono-num">{paper.tintStrength}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={paper.presetId === 'smooth-studio'}
                    value={paper.tintStrength}
                    onChange={(e) => onChange({ ...paper, tintStrength: Number(e.target.value) })}
                    className="w-full ps-slider"
                  />
                </label>

                <label className="flex items-start gap-2 pt-2 border-t border-[var(--ps-border)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paper.coupleWithBrushes}
                    disabled={paper.presetId === 'smooth-studio'}
                    onChange={(e) => onChange({ ...paper, coupleWithBrushes: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span className="space-y-0.5">
                    <span className="block font-medium text-[10.5px] text-[var(--ps-text)] flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-[var(--ps-accent-bright)]" />
                      Couple Brush Tooth &amp; Watercolor Granulation
                    </span>
                    <span className="block text-[9.5px] text-[var(--ps-text-muted)] leading-snug">
                      Watercolor washes, charcoal, pastel, and dry oil brushes automatically pool in this paper&rsquo;s physical valleys.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--ps-border)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onChange(createDefaultCanvasPaperSettings('smooth-studio'))}
                className="px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
              >
                Reset Smooth
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
