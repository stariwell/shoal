import React, { useState } from 'react';
import { Check, RotateCcw, Sparkles, X } from 'lucide-react';
import type { Layer, LayerEffects, PatternPresetId } from '../types/editor';
import { createDefaultLayerEffects } from '../types/editor';
import { LAYER_STYLE_PRESETS } from '../engine/smartObjects';

type StyleSectionId =
  | 'presets'
  | 'dropShadow'
  | 'innerShadow'
  | 'outerGlow'
  | 'innerGlow'
  | 'bevelEmboss'
  | 'satin'
  | 'stroke'
  | 'colorOverlay'
  | 'gradientOverlay'
  | 'patternOverlay';

interface LayerStylesModalProps {
  layer: Layer;
  onLivePreview: (effects: LayerEffects) => void;
  onCommit: (effects: LayerEffects) => void;
  onCancel: (originalEffects: LayerEffects) => void;
}

const STYLE_ITEMS: Array<{ id: Exclude<StyleSectionId, 'presets'>; label: string }> = [
  { id: 'bevelEmboss', label: 'Bevel & Emboss' },
  { id: 'stroke', label: 'Stroke' },
  { id: 'innerShadow', label: 'Inner Shadow' },
  { id: 'innerGlow', label: 'Inner Glow' },
  { id: 'satin', label: 'Satin' },
  { id: 'colorOverlay', label: 'Color Overlay' },
  { id: 'gradientOverlay', label: 'Gradient Overlay' },
  { id: 'patternOverlay', label: 'Pattern Overlay' },
  { id: 'outerGlow', label: 'Outer Glow' },
  { id: 'dropShadow', label: 'Drop Shadow' },
];

const PATTERN_OPTIONS: Array<{ id: PatternPresetId; label: string }> = [
  { id: 'dots', label: 'Polka Dots' },
  { id: 'halftone-dots', label: 'Comic Halftone' },
  { id: 'stripes', label: 'Diagonal Stripes' },
  { id: 'checker', label: 'Checkerboard' },
  { id: 'crosshatch', label: 'Crosshatch' },
  { id: 'hex', label: 'Hexagon Mesh' },
  { id: 'brick', label: 'Brickwork' },
  { id: 'paper-weave', label: 'Linen Weave' },
];

export const LayerStylesModal: React.FC<LayerStylesModalProps> = ({
  layer,
  onLivePreview,
  onCommit,
  onCancel,
}) => {
  const [original] = useState<LayerEffects>(() => {
    const def = createDefaultLayerEffects();
    const cur = layer.effects || def;
    return JSON.parse(JSON.stringify({ ...def, ...cur }));
  });
  const [fx, setFx] = useState<LayerEffects>(() => JSON.parse(JSON.stringify(original)));
  const [section, setSection] = useState<StyleSectionId>('dropShadow');
  const [previewEnabled, setPreviewEnabled] = useState(true);

  const pushUpdate = (next: LayerEffects) => {
    setFx(next);
    if (previewEnabled) onLivePreview(next);
  };

  const toggleEffect = (key: Exclude<StyleSectionId, 'presets'>) => {
    const def = createDefaultLayerEffects();
    const cur = fx[key] || def[key];
    if (!cur) return;
    const next: LayerEffects = {
      ...fx,
      [key]: { ...cur, enabled: !cur.enabled },
    };
    setSection(key);
    pushUpdate(next);
  };

  const patchEffect = <K extends Exclude<StyleSectionId, 'presets'>>(
    key: K,
    patch: Partial<NonNullable<LayerEffects[K]>>,
  ) => {
    const def = createDefaultLayerEffects();
    const cur = fx[key] || def[key];
    if (!cur) return;
    const next: LayerEffects = {
      ...fx,
      [key]: { ...cur, ...patch, enabled: true },
    };
    pushUpdate(next);
  };

  const handleTogglePreview = (enabled: boolean) => {
    setPreviewEnabled(enabled);
    onLivePreview(enabled ? fx : original);
  };

  const handleClearAll = () => {
    pushUpdate(createDefaultLayerEffects());
  };

  const isEnabled = (key: Exclude<StyleSectionId, 'presets'>) => Boolean(fx[key]?.enabled);

  return (
    <div
      data-testid="layer-styles-modal"
      role="dialog"
      aria-label="Layer Styles Studio"
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
    >
      <div className="shoal-modal w-full max-w-[740px] max-h-[88vh] rounded-xl overflow-hidden flex flex-col text-[12px] text-[var(--ps-text)]">
        {/* Header */}
        <div className="px-4 py-3 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded bg-[var(--ps-accent-soft)] text-[var(--ps-accent-bright)]">
              fx
            </span>
            <h2 className="font-semibold text-[13px] truncate">Layer Style — {layer.name}</h2>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--ps-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={previewEnabled}
                onChange={(e) => handleTogglePreview(e.target.checked)}
              />
              <span>Live Preview</span>
            </label>
            <button
              type="button"
              aria-label="Close Layer Styles"
              onClick={() => onCancel(original)}
              className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* Left Styles Checklist */}
          <div className="w-full sm:w-[210px] shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--ps-border)] bg-[var(--ps-bg-app)] p-2 overflow-y-auto space-y-0.5">
            <button
              type="button"
              onClick={() => setSection('presets')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left text-[11.5px] font-medium transition-colors cursor-pointer ${
                section === 'presets'
                  ? 'bg-[var(--ps-accent)] text-white'
                  : 'text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Style Presets</span>
            </button>

            <div className="h-px bg-[var(--ps-border-subtle)] my-1.5" />

            {STYLE_ITEMS.map((item) => {
              const checked = isEnabled(item.id);
              const active = section === item.id;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors ${
                    active ? 'bg-[var(--ps-accent-soft)] text-[var(--ps-text)]' : 'hover:bg-[var(--ps-bg-control)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    aria-label={`Enable ${item.label}`}
                    checked={checked}
                    onChange={() => toggleEffect(item.id)}
                    className="cursor-pointer shrink-0"
                  />
                  <button
                    type="button"
                    data-testid={`fx-tab-${item.id}`}
                    onClick={() => setSection(item.id)}
                    className="flex-1 text-left text-[11.5px] truncate cursor-pointer"
                  >
                    {item.label}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Right Inspector Controls */}
          <div className="flex-1 p-4 overflow-y-auto space-y-4">
            {section === 'presets' && (
              <div className="space-y-3">
                <div>
                  <div className="font-semibold text-[12.5px]">Curated Layer Style Presets</div>
                  <div className="text-[11px] text-[var(--ps-text-muted)]">
                    Apply non-destructive multi-effect combinations in one click, then refine any channel.
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {LAYER_STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`fx-preset-${preset.id}`}
                      onClick={() => pushUpdate(JSON.parse(JSON.stringify(preset.effects)))}
                      className="flex items-center gap-3 p-2.5 rounded-lg border border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] hover:border-[var(--ps-accent-bright)] text-left transition-colors cursor-pointer"
                    >
                      <div
                        className="w-10 h-10 rounded-md shrink-0 border border-white/15 shadow-inner flex items-center justify-center font-bold text-[12px] text-white"
                        style={{ background: preset.previewGradient }}
                      >
                        Aa
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-[11.5px] truncate">{preset.name}</div>
                        <div className="text-[10px] text-[var(--ps-text-muted)] line-clamp-2">{preset.description}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {section === 'dropShadow' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Drop Shadow</span>
                  <input
                    type="color"
                    aria-label="Drop shadow color"
                    value={fx.dropShadow.color}
                    onChange={(e) => patchEffect('dropShadow', { color: e.target.value })}
                    className="w-7 h-6 rounded cursor-pointer border border-[var(--ps-border-subtle)]"
                  />
                </div>
                <SliderRow label="Opacity" value={fx.dropShadow.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('dropShadow', { opacity: v })} />
                <SliderRow label="Blur Size" value={fx.dropShadow.blur} min={0} max={64} unit="px" onChange={(v) => patchEffect('dropShadow', { blur: v })} />
                <SliderRow label="Offset X" value={fx.dropShadow.offsetX} min={-60} max={60} unit="px" onChange={(v) => patchEffect('dropShadow', { offsetX: v })} />
                <SliderRow label="Offset Y" value={fx.dropShadow.offsetY} min={-60} max={60} unit="px" onChange={(v) => patchEffect('dropShadow', { offsetY: v })} />
              </div>
            )}

            {section === 'innerShadow' && fx.innerShadow && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Inner Shadow</span>
                  <input
                    type="color"
                    aria-label="Inner shadow color"
                    value={fx.innerShadow.color}
                    onChange={(e) => patchEffect('innerShadow', { color: e.target.value })}
                    className="w-7 h-6 rounded cursor-pointer border border-[var(--ps-border-subtle)]"
                  />
                </div>
                <SliderRow label="Opacity" value={fx.innerShadow.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('innerShadow', { opacity: v })} />
                <SliderRow label="Blur" value={fx.innerShadow.blur} min={0} max={48} unit="px" onChange={(v) => patchEffect('innerShadow', { blur: v })} />
                <SliderRow label="Offset X" value={fx.innerShadow.offsetX} min={-40} max={40} unit="px" onChange={(v) => patchEffect('innerShadow', { offsetX: v })} />
                <SliderRow label="Offset Y" value={fx.innerShadow.offsetY} min={-40} max={40} unit="px" onChange={(v) => patchEffect('innerShadow', { offsetY: v })} />
              </div>
            )}

            {section === 'outerGlow' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Outer Glow</span>
                  <input
                    type="color"
                    aria-label="Outer glow color"
                    value={fx.outerGlow.color}
                    onChange={(e) => patchEffect('outerGlow', { color: e.target.value })}
                    className="w-7 h-6 rounded cursor-pointer border border-[var(--ps-border-subtle)]"
                  />
                </div>
                <SliderRow label="Opacity" value={fx.outerGlow.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('outerGlow', { opacity: v })} />
                <SliderRow label="Spread / Blur" value={fx.outerGlow.blur} min={1} max={64} unit="px" onChange={(v) => patchEffect('outerGlow', { blur: v })} />
              </div>
            )}

            {section === 'innerGlow' && fx.innerGlow && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Inner Glow</span>
                  <input
                    type="color"
                    aria-label="Inner glow color"
                    value={fx.innerGlow.color}
                    onChange={(e) => patchEffect('innerGlow', { color: e.target.value })}
                    className="w-7 h-6 rounded cursor-pointer border border-[var(--ps-border-subtle)]"
                  />
                </div>
                <SliderRow label="Opacity" value={fx.innerGlow.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('innerGlow', { opacity: v })} />
                <SliderRow label="Choke / Size" value={fx.innerGlow.blur} min={1} max={48} unit="px" onChange={(v) => patchEffect('innerGlow', { blur: v })} />
              </div>
            )}

            {section === 'bevelEmboss' && fx.bevelEmboss && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Bevel &amp; Emboss</span>
                  <div className="flex items-center gap-2 text-[10.5px] text-[var(--ps-text-muted)]">
                    <label className="flex items-center gap-1">
                      Hi
                      <input
                        type="color"
                        value={fx.bevelEmboss.highlightColor}
                        onChange={(e) => patchEffect('bevelEmboss', { highlightColor: e.target.value })}
                        className="w-6 h-5 rounded cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      Sh
                      <input
                        type="color"
                        value={fx.bevelEmboss.shadowColor}
                        onChange={(e) => patchEffect('bevelEmboss', { shadowColor: e.target.value })}
                        className="w-6 h-5 rounded cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
                <SliderRow label="Depth" value={fx.bevelEmboss.depth} min={1} max={24} unit="px" onChange={(v) => patchEffect('bevelEmboss', { depth: v })} />
                <SliderRow label="Light Angle" value={fx.bevelEmboss.angleDeg} min={0} max={360} unit="°" onChange={(v) => patchEffect('bevelEmboss', { angleDeg: v })} />
                <SliderRow label="Opacity" value={fx.bevelEmboss.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('bevelEmboss', { opacity: v })} />
              </div>
            )}

            {section === 'satin' && fx.satin && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Satin Sheen</span>
                  <input
                    type="color"
                    aria-label="Satin color"
                    value={fx.satin.color}
                    onChange={(e) => patchEffect('satin', { color: e.target.value })}
                    className="w-7 h-6 rounded cursor-pointer border border-[var(--ps-border-subtle)]"
                  />
                </div>
                <SliderRow label="Opacity" value={fx.satin.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('satin', { opacity: v })} />
                <SliderRow label="Angle" value={fx.satin.angleDeg} min={0} max={360} unit="°" onChange={(v) => patchEffect('satin', { angleDeg: v })} />
                <SliderRow label="Distance" value={fx.satin.distance} min={1} max={40} unit="px" onChange={(v) => patchEffect('satin', { distance: v })} />
                <SliderRow label="Softness Blur" value={fx.satin.blur} min={0} max={40} unit="px" onChange={(v) => patchEffect('satin', { blur: v })} />
              </div>
            )}

            {section === 'stroke' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Stroke Outline</span>
                  <input
                    type="color"
                    aria-label="Stroke color"
                    value={fx.stroke.color}
                    onChange={(e) => patchEffect('stroke', { color: e.target.value })}
                    className="w-7 h-6 rounded cursor-pointer border border-[var(--ps-border-subtle)]"
                  />
                </div>
                <SliderRow label="Stroke Width" value={fx.stroke.width} min={1} max={36} unit="px" onChange={(v) => patchEffect('stroke', { width: v })} />
              </div>
            )}

            {section === 'colorOverlay' && fx.colorOverlay && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Color Overlay</span>
                  <input
                    type="color"
                    aria-label="Color overlay tint"
                    value={fx.colorOverlay.color}
                    onChange={(e) => patchEffect('colorOverlay', { color: e.target.value })}
                    className="w-7 h-6 rounded cursor-pointer border border-[var(--ps-border-subtle)]"
                  />
                </div>
                <SliderRow label="Opacity" value={fx.colorOverlay.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('colorOverlay', { opacity: v })} />
              </div>
            )}

            {section === 'gradientOverlay' && fx.gradientOverlay && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[12.5px]">Gradient Overlay</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Gradient start color"
                      value={fx.gradientOverlay.colorStart}
                      onChange={(e) => patchEffect('gradientOverlay', { colorStart: e.target.value })}
                      className="w-7 h-6 rounded cursor-pointer"
                    />
                    <span className="text-[var(--ps-text-muted)]">→</span>
                    <input
                      type="color"
                      aria-label="Gradient end color"
                      value={fx.gradientOverlay.colorEnd}
                      onChange={(e) => patchEffect('gradientOverlay', { colorEnd: e.target.value })}
                      className="w-7 h-6 rounded cursor-pointer"
                    />
                  </div>
                </div>
                <SliderRow label="Opacity" value={fx.gradientOverlay.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('gradientOverlay', { opacity: v })} />
                <SliderRow label="Angle" value={fx.gradientOverlay.angleDeg} min={0} max={360} unit="°" onChange={(v) => patchEffect('gradientOverlay', { angleDeg: v })} />
              </div>
            )}

            {section === 'patternOverlay' && fx.patternOverlay && (
              <div className="space-y-3">
                <div className="font-semibold text-[12.5px]">Pattern Overlay</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PATTERN_OPTIONS.map((p) => {
                    const active = fx.patternOverlay?.presetId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => patchEffect('patternOverlay', { presetId: p.id })}
                        className={`px-2.5 py-1.5 rounded-md border text-[11px] text-left cursor-pointer ${
                          active
                            ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent-bright)] text-[var(--ps-text)] font-medium'
                            : 'bg-[var(--ps-bg-app)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <SliderRow label="Scale" value={fx.patternOverlay.scale} min={25} max={250} unit="%" onChange={(v) => patchEffect('patternOverlay', { scale: v })} />
                <SliderRow label="Opacity" value={fx.patternOverlay.opacity} min={0} max={100} unit="%" onChange={(v) => patchEffect('patternOverlay', { opacity: v })} />
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex items-center justify-between">
          <button
            type="button"
            onClick={handleClearAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear All Styles
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCancel(original)}
              className="px-3.5 py-1.5 rounded-md bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11.5px] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="layer-styles-commit-btn"
              onClick={() => onCommit(fx)}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[11.5px] font-medium cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Apply Styles
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, unit, onChange }) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[var(--ps-text-muted)]">{label}</span>
      <span className="font-mono-num text-[var(--ps-text)]">
        {Math.round(value)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full ps-slider"
    />
  </label>
);
