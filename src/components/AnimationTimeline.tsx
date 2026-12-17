import React from 'react';
import {
  Bone,
  Copy,
  Download,
  FileArchive,
  Film,
  Grid,
  Layers,
  Pause,
  Pin,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { AnimationLoopMode, AnimationState, Layer } from '../types/editor';
import { getAnimationFrameLayers } from '../engine/animationEngine';

interface AnimationTimelineProps {
  layers: Layer[];
  animation: AnimationState;
  hasActiveRig?: boolean;
  onChangeAnimation: (patch: Partial<AnimationState>) => void;
  onSelectFrame: (frameIndex: number) => void;
  onAddFrame: () => void;
  onDuplicateFrame: () => void;
  onDeleteFrame: () => void;
  onExportGif: () => void;
  onExportApng?: () => void;
  onExportWebm?: () => void;
  onExportSpriteSheet: () => void;
  onExportPngSequenceZip?: () => void;
  onImportAnimationMedia?: () => void;
  onOpenRiggingTools?: () => void;
  onClose: () => void;
  exporting?: boolean;
}

export const AnimationTimeline: React.FC<AnimationTimelineProps> = ({
  layers,
  animation,
  hasActiveRig = false,
  onChangeAnimation,
  onSelectFrame,
  onAddFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onExportGif,
  onExportApng,
  onExportWebm,
  onExportSpriteSheet,
  onExportPngSequenceZip,
  onImportAnimationMedia,
  onOpenRiggingTools,
  onClose,
  exporting = false,
}) => {
  const frames = getAnimationFrameLayers(layers, animation);
  const safeIdx = Math.max(0, Math.min(Math.max(0, frames.length - 1), animation.activeFrameIndex));
  const activeFrame = frames[safeIdx];
  const activeHold = activeFrame ? animation.frameHolds[activeFrame.id] || 1 : 1;

  const cycleLoopMode = () => {
    const order: AnimationLoopMode[] = ['loop', 'ping-pong', 'once'];
    const next = order[(order.indexOf(animation.loopMode) + 1) % order.length];
    onChangeAnimation({ loopMode: next });
  };

  const setActiveFrameHold = (hold: number) => {
    if (!activeFrame) return;
    onChangeAnimation({
      frameHolds: {
        ...animation.frameHolds,
        [activeFrame.id]: Math.max(1, Math.min(8, hold)),
      },
    });
  };

  return (
    <section
      data-testid="animation-timeline"
      aria-label="2D Animation Assist Timeline"
      className="bg-[var(--ps-bg-panel)] border-t border-[var(--ps-border)] flex flex-col shrink-0 select-none z-20"
    >
      {/* Top Transport, Hold, Onion-Skin & Animation Format Strip */}
      <div className="px-3 py-1.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Film className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" />
          <span className="font-semibold whitespace-nowrap">Animation</span>
          <span className="text-[var(--ps-text-muted)] font-mono-num">
            · F{frames.length > 0 ? safeIdx + 1 : 0}/{frames.length}
          </span>

          <div className="w-px h-3.5 bg-[var(--ps-border-subtle)] mx-0.5" />

          {/* Transport Controls */}
          <button
            type="button"
            title="Previous Frame (,)"
            aria-label="Previous Frame"
            onClick={() => onSelectFrame(Math.max(0, safeIdx - 1))}
            className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="anim-play-btn"
            aria-label={animation.playing ? 'Pause Animation' : 'Play Animation'}
            onClick={() => onChangeAnimation({ playing: !animation.playing })}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer ${
              animation.playing
                ? 'bg-[var(--ps-accent)] text-white'
                : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)]'
            }`}
          >
            {animation.playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{animation.playing ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            title="Next Frame (.)"
            aria-label="Next Frame"
            onClick={() => onSelectFrame(Math.min(Math.max(0, frames.length - 1), safeIdx + 1))}
            className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={cycleLoopMode}
            title="Playback loop mode"
            className="flex items-center gap-1 px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] capitalize cursor-pointer"
          >
            <Repeat className="w-3 h-3 text-[var(--ps-accent-bright)]" />
            <span>{animation.loopMode}</span>
          </button>

          {/* FPS Slider */}
          <label className="flex items-center gap-1.5 pl-1.5 border-l border-[var(--ps-border-subtle)]">
            <span className="text-[var(--ps-text-muted)]">FPS</span>
            <input
              type="range"
              aria-label="Frames per second"
              min={4}
              max={30}
              value={animation.fps}
              onChange={(e) => onChangeAnimation({ fps: Number(e.target.value) })}
              className="w-14 ps-slider"
            />
            <span className="font-mono-num w-5 text-right">{animation.fps}</span>
          </label>

          {/* Active Frame Hold Duration */}
          {activeFrame && (
            <label className="hidden md:flex items-center gap-1 pl-1.5 border-l border-[var(--ps-border-subtle)]" title="How many ticks to hold the current frame">
              <span className="text-[var(--ps-text-muted)] text-[10px]">Hold</span>
              <select
                aria-label="Frame hold duration"
                value={activeHold}
                onChange={(e) => setActiveFrameHold(Number(e.target.value))}
                className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1 py-0.5 text-[10px] font-mono-num text-[var(--ps-text)]"
              >
                {[1, 2, 3, 4, 6, 8].map((h) => (
                  <option key={h} value={h}>
                    {h}×
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Onion Skin, Rigging Shortcut, Import & Export Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            data-testid="anim-onion-toggle"
            aria-pressed={animation.onionSkinEnabled}
            onClick={() => onChangeAnimation({ onionSkinEnabled: !animation.onionSkinEnabled })}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-medium cursor-pointer ${
              animation.onionSkinEnabled
                ? 'bg-[var(--ps-accent-soft)] border border-[var(--ps-accent-bright)] text-[var(--ps-text)]'
                : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>Onion</span>
          </button>

          {animation.onionSkinEnabled && (
            <div className="hidden xl:flex items-center gap-1.5 text-[10px] text-[var(--ps-text-muted)]">
              <label className="flex items-center gap-1" title="Previous frames tinted rose">
                <span className="text-rose-400 font-medium">P</span>
                <select
                  aria-label="Previous onion skin frames"
                  value={animation.onionPrevCount}
                  onChange={(e) => onChangeAnimation({ onionPrevCount: Number(e.target.value) })}
                  className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1 py-0.5 text-[10px] font-mono-num text-[var(--ps-text)]"
                >
                  {[0, 1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1" title="Next frames tinted cyan">
                <span className="text-cyan-400 font-medium">N</span>
                <select
                  aria-label="Next onion skin frames"
                  value={animation.onionNextCount}
                  onChange={(e) => onChangeAnimation({ onionNextCount: Number(e.target.value) })}
                  className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1 py-0.5 text-[10px] font-mono-num text-[var(--ps-text)]"
                >
                  {[0, 1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {onOpenRiggingTools && (
            <button
              type="button"
              data-testid="anim-rig-btn"
              onClick={onOpenRiggingTools}
              title="Open 2D Auto-Rigger & Weight Painter panel"
              className={`flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-medium cursor-pointer ${
                hasActiveRig
                  ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
                  : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)]'
              }`}
            >
              <Bone className="w-3 h-3" />
              <span>Rig</span>
            </button>
          )}

          {onImportAnimationMedia && (
            <button
              type="button"
              data-testid="anim-import-btn"
              onClick={onImportAnimationMedia}
              title="Import Animated GIF, Sprite Sheet, or .rig.json"
              className="flex items-center gap-1 px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span className="hidden sm:inline">Import</span>
            </button>
          )}

          <div className="w-px h-3.5 bg-[var(--ps-border-subtle)]" />

          {onExportApng && (
            <button
              type="button"
              data-testid="anim-export-apng-btn"
              disabled={exporting || frames.length === 0}
              onClick={onExportApng}
              title="Export lossless 24-bit RGBA Animated PNG (.apng)"
              className="flex items-center gap-1 px-2 py-1 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] disabled:opacity-50 text-white text-[10.5px] font-medium cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>{exporting ? 'Encoding...' : 'APNG'}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="anim-export-gif-btn"
            disabled={exporting || frames.length === 0}
            onClick={onExportGif}
            title="Export GIF89a animation"
            className="flex items-center gap-1 px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] disabled:opacity-50 text-[10.5px] font-medium cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>GIF</span>
          </button>

          {onExportWebm && (
            <button
              type="button"
              data-testid="anim-export-webm-btn"
              disabled={exporting || frames.length === 0}
              onClick={onExportWebm}
              title="Export WebM Video at exact FPS"
              className="hidden sm:flex items-center gap-1 px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] disabled:opacity-50 text-[10.5px] cursor-pointer"
            >
              <Video className="w-3 h-3" />
              <span>WebM</span>
            </button>
          )}

          <button
            type="button"
            disabled={exporting || frames.length === 0}
            onClick={onExportSpriteSheet}
            title="Export PNG Sprite Sheet + JSON Atlas bundle"
            className="hidden md:flex items-center gap-1 px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
          >
            <Grid className="w-3 h-3" />
            <span>Sheet+JSON</span>
          </button>

          {onExportPngSequenceZip && (
            <button
              type="button"
              disabled={exporting || frames.length === 0}
              onClick={onExportPngSequenceZip}
              title="Export numbered PNG Image Sequence (.zip)"
              className="hidden lg:flex items-center gap-1 px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
            >
              <FileArchive className="w-3 h-3" />
              <span>PNG ZIP</span>
            </button>
          )}

          <button
            type="button"
            aria-label="Close Animation Timeline"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Filmstrip Frame Rail */}
      <div className="px-3 py-2 flex items-center gap-2 overflow-x-auto bg-[var(--ps-bg-app)]">
        {frames.map((frame, idx) => {
          const isActive = idx === safeIdx;
          const hold = animation.frameHolds[frame.id] || 1;
          return (
            <button
              key={frame.id}
              type="button"
              data-testid={`anim-frame-${idx}`}
              onClick={() => onSelectFrame(idx)}
              className={`group relative shrink-0 w-[86px] rounded-md border overflow-hidden text-left transition-all cursor-pointer ${
                isActive
                  ? 'border-[var(--ps-accent-bright)] ring-1 ring-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]'
                  : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-panel)] hover:border-[var(--ps-text-muted)]'
              }`}
            >
              <div className="w-full h-11 checkerboard flex items-center justify-center overflow-hidden">
                {frame.thumbnail ? (
                  <img src={frame.thumbnail} alt={frame.name} className="w-full h-full object-contain" />
                ) : (
                  <span className="text-[9px] text-[var(--ps-text-muted)]">Blank</span>
                )}
              </div>
              <div className="px-1.5 py-0.5 flex items-center justify-between text-[9.5px] bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border-subtle)]">
                <span className="font-mono-num font-semibold">F{idx + 1}</span>
                <span className="truncate max-w-[46px] text-[var(--ps-text-muted)]">
                  {hold > 1 ? `${hold}×` : frame.name}
                </span>
              </div>
            </button>
          );
        })}

        {/* Frame Operations */}
        <div className="flex items-center gap-1 pl-2 border-l border-[var(--ps-border-subtle)] shrink-0">
          <button
            type="button"
            data-testid="anim-add-frame-btn"
            onClick={onAddFrame}
            title="Add New Animation Frame"
            className="flex flex-col items-center justify-center w-14 h-[62px] rounded-md border border-dashed border-[var(--ps-border)] hover:border-[var(--ps-accent-bright)] hover:bg-[var(--ps-accent-soft)] text-[10px] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
          <button
            type="button"
            onClick={onDuplicateFrame}
            disabled={!activeFrame}
            title="Duplicate Current Frame"
            className="flex flex-col items-center justify-center w-14 h-[62px] rounded-md border border-[var(--ps-border-subtle)] bg-[var(--ps-bg-panel)] hover:bg-[var(--ps-bg-control)] disabled:opacity-40 text-[10px] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Dup</span>
          </button>
          {activeFrame && (
            <button
              type="button"
              onClick={() =>
                onChangeAnimation({
                  pinnedBgLayerId: animation.pinnedBgLayerId === activeFrame.id ? null : activeFrame.id,
                })
              }
              title="Pin Active Frame as Static Background across all frames"
              className={`flex flex-col items-center justify-center w-14 h-[62px] rounded-md border text-[10px] gap-1 cursor-pointer ${
                animation.pinnedBgLayerId
                  ? 'border-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)] text-[var(--ps-text)]'
                  : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-panel)] hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              <span>Pin BG</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDeleteFrame}
            disabled={frames.length <= 1}
            title="Delete Current Frame"
            className="flex flex-col items-center justify-center w-12 h-[62px] rounded-md border border-[var(--ps-border-subtle)] bg-[var(--ps-bg-panel)] hover:border-rose-500/50 hover:text-rose-400 disabled:opacity-35 text-[10px] text-[var(--ps-text-muted)] gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Del</span>
          </button>
        </div>
      </div>
    </section>
  );
};
