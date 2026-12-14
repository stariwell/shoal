import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';

interface NavigatorPanelProps {
  displayCanvas: HTMLCanvasElement | null;
  docWidth: number;
  docHeight: number;
  zoom: number;
  pan: { x: number; y: number };
  viewportSize: { width: number; height: number };
  compositeTrigger: number;
  onChangeZoom: (z: number) => void;
  onChangePan: (p: { x: number; y: number }) => void;
  onZoomFit: () => void;
  onZoom100: () => void;
}

export const NavigatorPanel: React.FC<NavigatorPanelProps> = ({
  displayCanvas,
  docWidth,
  docHeight,
  zoom,
  pan,
  viewportSize,
  compositeTrigger,
  onChangeZoom,
  onChangePan,
  onZoomFit,
  onZoom100,
}) => {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);
  const [zoomDraft, setZoomDraft] = useState(String(Math.round(zoom * 100)));

  useEffect(() => {
    setZoomDraft(String(Math.round(zoom * 100)));
  }, [zoom]);

  // Compute letterboxed preview geometry inside a compact 240x108 box
  const boxW = 240;
  const boxH = 108;
  const scale = Math.min((boxW - 12) / Math.max(1, docWidth), (boxH - 12) / Math.max(1, docHeight));
  const drawW = Math.max(1, docWidth * scale);
  const drawH = Math.max(1, docHeight * scale);
  const offsetX = (boxW - drawW) / 2;
  const offsetY = (boxH - drawH) / 2;

  // Draw live thumbnail + authentic Photoshop red viewport proxy box
  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, boxW, boxH);
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, boxW, boxH);

    // Checkerboard behind document bounds
    ctx.fillStyle = '#383838';
    ctx.fillRect(offsetX, offsetY, drawW, drawH);

    if (displayCanvas && displayCanvas.width > 0 && displayCanvas.height > 0) {
      ctx.drawImage(displayCanvas, offsetX, offsetY, drawW, drawH);
    }

    // Subtle border around document preview
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(offsetX + 0.5, offsetY + 0.5, drawW - 1, drawH - 1);

    // Compute visible portion of the document in doc coordinates
    // Center of viewport in doc coords is: (docWidth/2 - pan.x/zoom, docHeight/2 - pan.y/zoom)
    const vpW = Math.max(120, viewportSize.width || 900);
    const vpH = Math.max(120, viewportSize.height || 620);
    const visDocW = vpW / zoom;
    const visDocH = vpH / zoom;
    const visDocX = docWidth / 2 - pan.x / zoom - visDocW / 2;
    const visDocY = docHeight / 2 - pan.y / zoom - visDocH / 2;

    // Clamp proxy box cleanly to preview bounds
    const rx = Math.max(offsetX, offsetX + visDocX * scale);
    const ry = Math.max(offsetY, offsetY + visDocY * scale);
    const rRight = Math.min(offsetX + drawW, offsetX + (visDocX + visDocW) * scale);
    const rBottom = Math.min(offsetY + drawH, offsetY + (visDocY + visDocH) * scale);
    const rw = Math.max(8, rRight - rx);
    const rh = Math.max(8, rBottom - ry);

    // Authentic Photoshop red Navigator proxy outline
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.75;
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
    ctx.fillRect(rx, ry, rw, rh);
  }, [displayCanvas, docWidth, docHeight, zoom, pan, viewportSize, compositeTrigger, drawW, drawH, offsetX, offsetY, scale]);

  const panToClientPoint = (clientX: number, clientY: number) => {
    const c = previewRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((clientX - rect.left) / Math.max(1, rect.width)) * boxW;
    const py = ((clientY - rect.top) / Math.max(1, rect.height)) * boxH;
    const docX = Math.max(0, Math.min(docWidth, (px - offsetX) / scale));
    const docY = Math.max(0, Math.min(docHeight, (py - offsetY) / scale));
    // Invert center equation: pan.x = (docWidth/2 - docX) * zoom
    onChangePan({
      x: Math.round((docWidth / 2 - docX) * zoom),
      y: Math.round((docHeight / 2 - docY) * zoom),
    });
  };

  return (
    <div className="space-y-1.5" data-testid="navigator-panel">
      <div className="relative rounded border border-[var(--ps-border-subtle)] overflow-hidden bg-[#181818]">
        <canvas
          ref={previewRef}
          width={boxW}
          height={boxH}
          aria-label="Navigator document overview — drag to pan canvas"
          onPointerDown={(e) => {
            draggingRef.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            panToClientPoint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            panToClientPoint(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          className="w-full h-[108px] block cursor-grab active:cursor-grabbing touch-none"
        />
      </div>

      {/* Bottom Zoom Controls: Editable % + Mountain Zoom Slider + Fit/100% */}
      <div className="flex items-center gap-1.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = Number(zoomDraft);
            if (Number.isFinite(parsed)) {
              onChangeZoom(Math.max(0.1, Math.min(8, Number((parsed / 100).toFixed(2)))));
            }
          }}
          className="flex items-center"
        >
          <input
            type="text"
            aria-label="Navigator zoom percentage"
            value={zoomDraft}
            onChange={(e) => setZoomDraft(e.target.value.replace(/[^0-9]/g, ''))}
            onBlur={() => {
              const parsed = Number(zoomDraft);
              if (Number.isFinite(parsed) && parsed >= 10) {
                onChangeZoom(Math.max(0.1, Math.min(8, Number((parsed / 100).toFixed(2)))));
              } else {
                setZoomDraft(String(Math.round(zoom * 100)));
              }
            }}
            className="w-11 px-1 py-0.5 text-[10px] font-mono-num text-right bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
          />
          <span className="ml-0.5 text-[10px] text-[var(--ps-text-muted)]">%</span>
        </form>

        <button
          type="button"
          aria-label="Navigator zoom out"
          onClick={() => onChangeZoom(Math.max(0.1, Number((zoom / 1.2).toFixed(2))))}
          className="p-0.5 text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
        >
          <Minus className="w-3 h-3" />
        </button>

        <input
          type="range"
          aria-label="Navigator zoom slider"
          min={10}
          max={800}
          value={Math.round(zoom * 100)}
          onChange={(e) => onChangeZoom(Number((Number(e.target.value) / 100).toFixed(2)))}
          className="flex-1 min-w-0 ps-slider"
        />

        <button
          type="button"
          aria-label="Navigator zoom in"
          onClick={() => onChangeZoom(Math.min(8, Number((zoom * 1.2).toFixed(2))))}
          className="p-0.5 text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-1.5 text-[10px]">
        <button
          type="button"
          onClick={onZoomFit}
          className="flex-1 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-center gap-1 cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" /> Fit Screen
        </button>
        <button
          type="button"
          onClick={onZoom100}
          className="flex-1 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] font-mono-num cursor-pointer"
        >
          100% (Ctrl+1)
        </button>
      </div>
    </div>
  );
};
