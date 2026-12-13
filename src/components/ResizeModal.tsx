import React, { useState } from 'react';
import { Expand, Link2, Link2Off, Scaling, X } from 'lucide-react';

export type AnchorPosition =
  | 'tl'
  | 'tc'
  | 'tr'
  | 'ml'
  | 'mc'
  | 'mr'
  | 'bl'
  | 'bc'
  | 'br';

interface ResizeModalProps {
  mode: 'image' | 'canvas';
  currentWidth: number;
  currentHeight: number;
  currentDpi: number;
  onApplyImageSize: (width: number, height: number, dpi: number) => void;
  onApplyCanvasSize: (width: number, height: number, anchor: AnchorPosition) => void;
  onClose: () => void;
}

const ANCHORS: AnchorPosition[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];

export const ResizeModal: React.FC<ResizeModalProps> = ({
  mode,
  currentWidth,
  currentHeight,
  currentDpi,
  onApplyImageSize,
  onApplyCanvasSize,
  onClose,
}) => {
  const [width, setWidth] = useState(currentWidth);
  const [height, setHeight] = useState(currentHeight);
  const [dpi, setDpi] = useState(currentDpi);
  const [lockRatio, setLockRatio] = useState(true);
  const [anchor, setAnchor] = useState<AnchorPosition>('mc');

  const ratio = currentWidth / Math.max(1, currentHeight);

  const handleWidthChange = (nextW: number) => {
    setWidth(nextW);
    if (mode === 'image' && lockRatio && nextW > 0) {
      setHeight(Math.max(1, Math.round(nextW / ratio)));
    }
  };

  const handleHeightChange = (nextH: number) => {
    setHeight(nextH);
    if (mode === 'image' && lockRatio && nextH > 0) {
      setWidth(Math.max(1, Math.round(nextH * ratio)));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clampedW = Math.max(16, Math.min(8192, Math.round(width)));
    const clampedH = Math.max(16, Math.min(8192, Math.round(height)));
    if (mode === 'image') {
      onApplyImageSize(clampedW, clampedH, Math.max(36, Math.min(1200, Math.round(dpi))));
    } else {
      onApplyCanvasSize(clampedW, clampedH, anchor);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'image' ? 'Image Size' : 'Canvas Size'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="w-full max-w-md bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <h2 className="text-xs font-semibold flex items-center gap-2">
            {mode === 'image' ? (
              <>
                <Scaling className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Image Size (Alt+Ctrl+I)
              </>
            ) : (
              <>
                <Expand className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Canvas Size (Alt+Ctrl+C)
              </>
            )}
          </h2>
          <button
            type="button"
            aria-label="Close resize dialog"
            onClick={onClose}
            className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 text-xs">
          <div className="p-2.5 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] flex items-center justify-between">
            <span className="text-[var(--ps-text-muted)]">Current Dimensions</span>
            <span className="font-mono-num font-semibold">
              {currentWidth} × {currentHeight} px ({currentDpi} ppi)
            </span>
          </div>

          <div className="flex items-end gap-2">
            <label className="flex-1 space-y-1">
              <span className="text-[11px] text-[var(--ps-text-muted)]">Width (px)</span>
              <input
                type="number"
                min={16}
                max={8192}
                value={width}
                onChange={(e) => handleWidthChange(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
              />
            </label>

            {mode === 'image' && (
              <button
                type="button"
                title={lockRatio ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
                onClick={() => setLockRatio((v) => !v)}
                className={`p-2 rounded border cursor-pointer ${
                  lockRatio
                    ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent-bright)] text-[var(--ps-accent-bright)]'
                    : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)]'
                }`}
              >
                {lockRatio ? <Link2 className="w-4 h-4" /> : <Link2Off className="w-4 h-4" />}
              </button>
            )}

            <label className="flex-1 space-y-1">
              <span className="text-[11px] text-[var(--ps-text-muted)]">Height (px)</span>
              <input
                type="number"
                min={16}
                max={8192}
                value={height}
                onChange={(e) => handleHeightChange(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
              />
            </label>
          </div>

          {mode === 'image' ? (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--ps-text-muted)]">Resolution (Pixels/Inch)</span>
                <input
                  type="number"
                  min={36}
                  max={1200}
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
                />
              </label>
              <p className="text-[11px] text-[var(--ps-text-muted)]">
                Resamples all raster layers, layer masks, vector coordinates, and typography proportionally.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] text-[var(--ps-text-muted)]">Anchor Position</div>
              <div className="flex items-center gap-4">
                <div className="grid grid-cols-3 gap-1 w-24 h-24 p-1 bg-[var(--ps-bg-app)] border border-[var(--ps-border)] rounded">
                  {ANCHORS.map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      aria-label={`Anchor ${pos}`}
                      onClick={() => setAnchor(pos)}
                      className={`rounded flex items-center justify-center cursor-pointer transition-colors ${
                        anchor === pos
                          ? 'bg-[var(--ps-accent)] text-white'
                          : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)]'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${anchor === pos ? 'bg-white' : 'bg-[var(--ps-text-dim)]'}`} />
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[var(--ps-text-muted)] leading-relaxed flex-1">
                  Expands or crops the document canvas without scaling layer artwork, pinned to the selected anchor.
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--ps-border)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
            >
              OK
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
