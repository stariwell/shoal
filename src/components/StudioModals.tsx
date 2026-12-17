import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Cpu,
  Crosshair,
  Download,
  FileImage,
  Globe,
  HardDrive,
  Keyboard,
  LogOut,
  Palette,
  PenTool,
  Pin,
  Share2,
  Sliders,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  formatWorkspaceLastVisited,
  type SavedSharedWorkspace,
} from '../engine/sharedWorkspaces';
import type {
  AuthUser,
  BitDepth,
  CanvasPaperPresetId,
  CloudProjectSummary,
  ColorMode,
  ColorProfile,
  CursorStyle,
  DocumentBackgroundType,
  DocumentUnit,
  ExportFormat,
  LocaleCode,
  ResolutionUnit,
  ShortcutBinding,
  ToolId,
  UITheme,
} from '../types/editor';
import { CANVAS_PAPER_PRESETS, getPaperPreviewDataUrl } from '../engine/paperTextures';
import type { ExportPrintOptions } from '../engine/studioSuiteNext20';
import { EXPORT_FORMAT_META } from '../engine/formats';
import { LOCALE_LABELS } from '../i18n/translations';
import { DEFAULT_SHORTCUTS, DEFAULT_TOOLBAR_ORDER, findShortcutConflict, formatShortcut } from '../engine/shortcuts';
import {
  DOCUMENT_PRESETS,
  DOCUMENT_UNIT_LABELS,
  estimateDocumentMemoryBytes,
  formatMegabytes,
  pixelsToUnit,
  ppiToResolution,
  resolutionToPpi,
  unitToPixels,
  type DocumentPreset,
  type NewDocumentSpec,
} from '../engine/documentUnits';
import { CURSOR_STYLE_OPTIONS } from '../engine/cursorPreview';
import type { ColorWheelMode } from '../engine/colorWheel';
import type { PressureCurve, TabletSettings } from '../engine/tablet';
import type { StudioUserSettings } from '../engine/layerImport';
import type { WorkspaceLayoutState } from '../engine/workspaceLayout';
import { TOOL_REGISTRY } from './Toolbar';
import { getRecentLogs } from '../utils/logger';
import { ShoalLogo } from './ShoalLogo';

import samplePavilionUrl from '../assets/images/sample_editorial_photo_1797175685409.jpg';
import sampleStillLifeUrl from '../assets/images/sample_studio_portrait_1797175685164.jpg';

/* 1. PRO NEW DOCUMENT & PRECISION RESOLUTION MODAL */
interface NewDocModalProps {
  onCreate: (opts: NewDocumentSpec) => void;
  onClose: () => void;
}

const CUSTOM_DOC_PRESETS_KEY = 'shoal_custom_doc_presets_v1';

function loadSavedDocPresets(): DocumentPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_DOC_PRESETS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const NewDocModal: React.FC<NewDocModalProps> = ({ onCreate, onClose }) => {
  const [category, setCategory] = useState<'All' | 'Illustration' | 'Print' | 'Web' | 'Social' | 'Film' | 'Saved'>('All');
  const [savedPresets, setSavedPresets] = useState<DocumentPreset[]>(() => loadSavedDocPresets());

  const [name, setName] = useState('Untitled-1');
  const [unit, setUnit] = useState<DocumentUnit>('px');
  const [widthVal, setWidthVal] = useState<number>(1920);
  const [heightVal, setHeightVal] = useState<number>(1080);
  const [aspectLocked, setAspectLocked] = useState(false);
  const [aspectRatio, setAspectRatio] = useState(1920 / 1080);

  const [resUnit, setResUnit] = useState<ResolutionUnit>('ppi');
  const [resolutionVal, setResolutionVal] = useState<number>(300);

  const [colorMode, setColorMode] = useState<ColorMode>('RGB');
  const [bitDepth, setBitDepth] = useState<BitDepth>(8);
  const [colorProfile, setColorProfile] = useState<ColorProfile>('sRGB IEC61966-2.1');
  const [bg, setBg] = useState<DocumentBackgroundType>('white');
  const [customBgColor, setCustomBgColor] = useState('#f8fafc');
  const [paperPreset, setPaperPreset] = useState<CanvasPaperPresetId>('smooth-studio');

  const ppi = Math.max(1, Math.min(2400, Math.round(resolutionToPpi(resolutionVal, resUnit))));
  const widthPx = unitToPixels(widthVal, unit, ppi);
  const heightPx = unitToPixels(heightVal, unit, ppi);
  const physWIn = pixelsToUnit(widthPx, 'in', ppi);
  const physHIn = pixelsToUnit(heightPx, 'in', ppi);
  const ramText = formatMegabytes(estimateDocumentMemoryBytes(widthPx, heightPx, bitDepth, colorMode));
  const isLandscape = widthPx >= heightPx;

  const handleUnitChange = (nextUnit: DocumentUnit) => {
    const nextW = pixelsToUnit(widthPx, nextUnit, ppi);
    const nextH = pixelsToUnit(heightPx, nextUnit, ppi);
    setUnit(nextUnit);
    setWidthVal(nextW);
    setHeightVal(nextH);
  };

  const handleResUnitChange = (nextResUnit: ResolutionUnit) => {
    setResolutionVal(ppiToResolution(ppi, nextResUnit));
    setResUnit(nextResUnit);
  };

  const handleWidthInput = (raw: number) => {
    const val = Math.max(0.01, raw);
    setWidthVal(val);
    if (aspectLocked && aspectRatio > 0) {
      const nextH = unit === 'px' ? Math.max(16, Math.round(val / aspectRatio)) : Number((val / aspectRatio).toFixed(2));
      setHeightVal(nextH);
    }
  };

  const handleHeightInput = (raw: number) => {
    const val = Math.max(0.01, raw);
    setHeightVal(val);
    if (aspectLocked && aspectRatio > 0) {
      const nextW = unit === 'px' ? Math.max(16, Math.round(val * aspectRatio)) : Number((val * aspectRatio).toFixed(2));
      setWidthVal(nextW);
    }
  };

  const setOrientation = (target: 'portrait' | 'landscape') => {
    if ((target === 'landscape' && widthVal < heightVal) || (target === 'portrait' && widthVal > heightVal)) {
      const w = widthVal;
      const h = heightVal;
      setWidthVal(h);
      setHeightVal(w);
      setAspectRatio(h / Math.max(0.01, w));
    }
  };

  const applyPreset = (p: DocumentPreset) => {
    setUnit(p.unit);
    setWidthVal(p.width);
    setHeightVal(p.height);
    setAspectRatio(p.width / Math.max(0.01, p.height));
    setResUnit('ppi');
    setResolutionVal(p.dpi);
    if (p.colorMode) setColorMode(p.colorMode);
    if (p.bg) setBg(p.bg);
    setName(p.label.replace(/[^a-zA-Z0-9]+/g, '_'));
  };

  const handleSaveCustomPreset = () => {
    const next: DocumentPreset = {
      id: `custom-${Date.now()}`,
      label: name.trim() || `${widthVal}×${heightVal} ${unit}`,
      category: 'Illustration',
      width: widthVal,
      height: heightVal,
      unit,
      dpi: ppi,
      colorMode,
      bg,
    };
    const updated = [next, ...savedPresets].slice(0, 12);
    setSavedPresets(updated);
    try {
      localStorage.setItem(CUSTOM_DOC_PRESETS_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage quota
    }
    setCategory('Saved');
  };

  const visiblePresets =
    category === 'Saved'
      ? savedPresets
      : category === 'All'
        ? DOCUMENT_PRESETS
        : DOCUMENT_PRESETS.filter((p) => p.category === category);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New Document"
      data-testid="new-doc-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-3"
    >
      <div className="w-full max-w-4xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-lg shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShoalLogo size={18} />
            <h2 className="text-xs font-semibold">New Document Studio — Precision Dimensions &amp; Resolution</h2>
          </div>
          <button
            type="button"
            aria-label="Close new document dialog"
            onClick={onClose}
            className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          {/* Left: Categorized Presets + Editorial Photo Starters */}
          <div className="lg:col-span-7 p-3.5 overflow-y-auto space-y-3 border-b lg:border-b-0 lg:border-r border-[var(--ps-border)]">
            <div className="flex items-center gap-1 flex-wrap">
              {(['All', 'Illustration', 'Print', 'Web', 'Social', 'Film', 'Saved'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
                    category === cat
                      ? 'bg-[var(--ps-accent)] text-white'
                      : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                  }`}
                >
                  {cat}
                  {cat === 'Saved' && savedPresets.length > 0 ? ` (${savedPresets.length})` : ''}
                </button>
              ))}
            </div>

            {visiblePresets.length === 0 ? (
              <div className="p-6 text-center rounded border border-dashed border-[var(--ps-border-subtle)] text-[11px] text-[var(--ps-text-muted)]">
                No saved custom presets yet. Configure your preferred dimensions on the right and click &ldquo;Save Preset&rdquo;.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {visiblePresets.map((p) => {
                  const pW = unitToPixels(p.width, p.unit, p.dpi);
                  const pH = unitToPixels(p.height, p.unit, p.dpi);
                  const selected = Math.abs(pW - widthPx) <= 1 && Math.abs(pH - heightPx) <= 1 && p.dpi === ppi;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={`p-2 text-left rounded border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent)] text-[var(--ps-text)]'
                          : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] border-[var(--ps-border-subtle)]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold truncate">{p.label}</div>
                      <div className="text-[10px] font-mono-num text-[var(--ps-text-muted)] mt-0.5">
                        {p.width} × {p.height} {p.unit}
                      </div>
                      <div className="text-[9.5px] font-mono-num text-[var(--ps-text-dim)]">
                        {p.dpi} ppi · {p.colorMode || 'RGB'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-2 border-t border-[var(--ps-border)] space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[var(--ps-text-muted)]">Optional Photo Starters</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onCreate({
                      name: 'Coastal_Pavilion',
                      width: 1280,
                      height: 720,
                      dpi: 72,
                      bg: 'white',
                      templateUrl: samplePavilionUrl,
                    })
                  }
                  className="group rounded overflow-hidden border border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] text-left cursor-pointer flex items-center gap-2 pr-2"
                >
                  <img src={samplePavilionUrl} alt="Coastal Pavilion starter" className="w-16 h-12 object-cover shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium truncate">Coastal Pavilion</div>
                    <div className="text-[9.5px] font-mono-num text-[var(--ps-text-muted)]">1280×720 photo</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreate({
                      name: 'Botanical_Still_Life',
                      width: 1200,
                      height: 900,
                      dpi: 72,
                      bg: 'white',
                      templateUrl: sampleStillLifeUrl,
                    })
                  }
                  className="group rounded overflow-hidden border border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] text-left cursor-pointer flex items-center gap-2 pr-2"
                >
                  <img src={sampleStillLifeUrl} alt="Botanical Still Life starter" className="w-16 h-12 object-cover shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium truncate">Ceramic Still Life</div>
                    <div className="text-[9.5px] font-mono-num text-[var(--ps-text-muted)]">1200×900 photo</div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Full Precision Controls */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onCreate({
                name: name.trim() || 'Untitled-1',
                width: widthPx,
                height: heightPx,
                dpi: ppi,
                bg,
                customBgColor: bg === 'custom' ? customBgColor : undefined,
                colorMode,
                bitDepth,
                colorProfile,
                paperPreset,
              });
            }}
            className="lg:col-span-5 bg-[var(--ps-bg-app)] p-3.5 overflow-y-auto space-y-3 flex flex-col justify-between text-xs"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[11.5px]">Document Specifications</span>
                <button
                  type="button"
                  onClick={handleSaveCustomPreset}
                  className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10px] font-medium cursor-pointer"
                >
                  + Save Preset
                </button>
              </div>

              <label className="block space-y-1">
                <span className="text-[10.5px] text-[var(--ps-text-muted)]">Document Name</span>
                <input
                  type="text"
                  aria-label="Document Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-xs"
                />
              </label>

              {/* Width, Height, Unit & Orientation */}
              <div className="grid grid-cols-12 gap-1.5 items-end">
                <label className="col-span-4 space-y-1">
                  <span className="text-[10.5px] text-[var(--ps-text-muted)]">Width</span>
                  <input
                    type="number"
                    aria-label="Document Width"
                    step={unit === 'px' ? 1 : 0.1}
                    min={unit === 'px' ? 16 : 0.1}
                    max={unit === 'px' ? 8192 : 200}
                    value={widthVal}
                    onChange={(e) => handleWidthInput(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded font-mono-num"
                  />
                </label>
                <label className="col-span-4 space-y-1">
                  <span className="text-[10.5px] text-[var(--ps-text-muted)]">Height</span>
                  <input
                    type="number"
                    aria-label="Document Height"
                    step={unit === 'px' ? 1 : 0.1}
                    min={unit === 'px' ? 16 : 0.1}
                    max={unit === 'px' ? 8192 : 200}
                    value={heightVal}
                    onChange={(e) => handleHeightInput(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded font-mono-num"
                  />
                </label>
                <label className="col-span-4 space-y-1">
                  <span className="text-[10.5px] text-[var(--ps-text-muted)]">Units</span>
                  <select
                    aria-label="Dimension Unit"
                    value={unit}
                    onChange={(e) => handleUnitChange(e.target.value as DocumentUnit)}
                    className="w-full px-1.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                  >
                    {(Object.keys(DOCUMENT_UNIT_LABELS) as DocumentUnit[]).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Orientation + Aspect Lock Row */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={!isLandscape}
                    onClick={() => setOrientation('portrait')}
                    className={`px-2 py-1 rounded text-[10.5px] border cursor-pointer ${
                      !isLandscape
                        ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                        : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)]'
                    }`}
                  >
                    Portrait
                  </button>
                  <button
                    type="button"
                    aria-pressed={isLandscape}
                    onClick={() => setOrientation('landscape')}
                    className={`px-2 py-1 rounded text-[10.5px] border cursor-pointer ${
                      isLandscape
                        ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                        : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)]'
                    }`}
                  >
                    Landscape
                  </button>
                </div>
                <label className="flex items-center gap-1.5 text-[10.5px] text-[var(--ps-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aspectLocked}
                    onChange={(e) => {
                      setAspectLocked(e.target.checked);
                      if (e.target.checked) setAspectRatio(widthVal / Math.max(0.01, heightVal));
                    }}
                  />
                  <span>Lock Aspect</span>
                </label>
              </div>

              {/* Resolution & Quick DPI Presets */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-12 gap-1.5 items-end">
                  <label className="col-span-6 space-y-1">
                    <span className="text-[10.5px] text-[var(--ps-text-muted)]">Resolution</span>
                    <input
                      type="number"
                      aria-label="Document Resolution"
                      min={1}
                      max={2400}
                      step={resUnit === 'ppi' ? 1 : 0.1}
                      value={resolutionVal}
                      onChange={(e) => setResolutionVal(Math.max(1, Number(e.target.value)))}
                      className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded font-mono-num"
                    />
                  </label>
                  <label className="col-span-6 space-y-1">
                    <span className="text-[10.5px] text-[var(--ps-text-muted)]">Density Unit</span>
                    <select
                      aria-label="Resolution Unit"
                      value={resUnit}
                      onChange={(e) => handleResUnitChange(e.target.value as ResolutionUnit)}
                      className="w-full px-1.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                    >
                      <option value="ppi">Pixels / Inch</option>
                      <option value="ppcm">Pixels / cm</option>
                    </select>
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  {[72, 150, 300, 600].map((presetDpi) => (
                    <button
                      key={presetDpi}
                      type="button"
                      onClick={() => {
                        setResUnit('ppi');
                        setResolutionVal(presetDpi);
                      }}
                      className={`flex-1 py-0.5 rounded text-[10px] font-mono-num border cursor-pointer ${
                        ppi === presetDpi
                          ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent)] text-[var(--ps-accent-bright)] font-semibold'
                          : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)]'
                      }`}
                    >
                      {presetDpi}
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Mode, Bit Depth & Color Profile */}
              <div className="grid grid-cols-12 gap-1.5">
                <label className="col-span-7 space-y-1">
                  <span className="text-[10.5px] text-[var(--ps-text-muted)]">Color Mode</span>
                  <select
                    aria-label="Color Mode"
                    value={colorMode}
                    onChange={(e) => setColorMode(e.target.value as ColorMode)}
                    className="w-full px-1.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                  >
                    <option value="RGB">RGB Color</option>
                    <option value="CMYK">CMYK Color</option>
                    <option value="Grayscale">Grayscale</option>
                  </select>
                </label>
                <label className="col-span-5 space-y-1">
                  <span className="text-[10.5px] text-[var(--ps-text-muted)]">Bit Depth</span>
                  <select
                    aria-label="Bit Depth"
                    value={bitDepth}
                    onChange={(e) => setBitDepth(Number(e.target.value) as BitDepth)}
                    className="w-full px-1.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                  >
                    <option value={8}>8-bit</option>
                    <option value={16}>16-bit</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[10.5px] text-[var(--ps-text-muted)]">Color Profile</span>
                <select
                  aria-label="Color Profile"
                  value={colorProfile}
                  onChange={(e) => setColorProfile(e.target.value as ColorProfile)}
                  className="w-full px-1.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                >
                  <option value="sRGB IEC61966-2.1">sRGB IEC61966-2.1 (Web / Standard)</option>
                  <option value="Display P3">Display P3 (Wide Gamut)</option>
                  <option value="Adobe RGB (1998)">Adobe RGB (1998) (Print)</option>
                </select>
              </label>

              {/* Background Contents */}
              <div className="space-y-1">
                <span className="text-[10.5px] text-[var(--ps-text-muted)]">Background Contents</span>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Background Contents"
                    value={bg}
                    onChange={(e) => setBg(e.target.value as DocumentBackgroundType)}
                    className="flex-1 px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                  >
                    <option value="white">White (Blank Page)</option>
                    <option value="transparent">Transparent</option>
                    <option value="black">Black (#000000)</option>
                    <option value="dark">Studio Dark (#1e1e1e)</option>
                    <option value="custom">Custom Color...</option>
                  </select>
                  {bg === 'custom' && (
                    <input
                      type="color"
                      aria-label="Custom background color"
                      value={customBgColor}
                      onChange={(e) => setCustomBgColor(e.target.value)}
                      className="w-8 h-8 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer shrink-0"
                    />
                  )}
                </div>
              </div>

              {/* Artist Paper & Canvas Surface */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] text-[var(--ps-text-muted)]">Paper &amp; Canvas Surface</span>
                  <span className="text-[9.5px] text-[var(--ps-text-dim)]">Live non-destructive grain</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <img
                    src={getPaperPreviewDataUrl(paperPreset)}
                    alt=""
                    className="w-10 h-7 rounded border border-[var(--ps-border-subtle)] object-cover shrink-0"
                  />
                  <select
                    aria-label="Paper and Canvas Surface"
                    value={paperPreset}
                    onChange={(e) => setPaperPreset(e.target.value as CanvasPaperPresetId)}
                    className="flex-1 px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                  >
                    {CANVAS_PAPER_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.gsm})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Live Pixel & Memory Readout */}
              <div className="p-2 rounded bg-[var(--ps-bg-panel)] border border-[var(--ps-border)] flex items-center justify-between text-[10px] font-mono-num">
                <div className="space-y-0.5">
                  <div className="text-[var(--ps-text)] font-semibold">
                    {widthPx} × {heightPx} px @ {ppi} ppi
                  </div>
                  <div className="text-[var(--ps-text-muted)]">
                    Print: {physWIn} × {physHIn} in
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[var(--ps-text-dim)]">Est. Layer RAM</div>
                  <div className="text-[var(--ps-accent-bright)] font-semibold">{ramText}</div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white cursor-pointer"
            >
              Create Blank Document ({widthPx}×{heightPx})
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

/* 2. UNIVERSAL 12-FORMAT EXPORT & SOCIAL MEDIA SHARE MODAL */
interface ExportModalProps {
  docName: string;
  docWidth: number;
  docHeight: number;
  onExportImage: (format: ExportFormat, quality: number, printOpts?: ExportPrintOptions) => void;
  onCopyToClipboard: () => Promise<boolean>;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  docName,
  docWidth,
  docHeight,
  onExportImage,
  onCopyToClipboard,
  onClose,
}) => {
  const [format, setFormat] = useState<ExportFormat>('psd');
  const [quality, setQuality] = useState(92);
  const [exportScale, setExportScale] = useState<number>(1);
  const [trimTransparent, setTrimTransparent] = useState(false);
  const [cropMarks, setCropMarks] = useState(false);
  const [bleedPx, setBleedPx] = useState(18);
  const [copied, setCopied] = useState(false);

  const selectedMeta = EXPORT_FORMAT_META.find((m) => m.id === format) || EXPORT_FORMAT_META[0];
  const categories = ['Project', 'Web', 'Print & Pro', 'Game & Icon', 'Vector', 'Animation & Rig'] as const;
  const isSpecialPackage =
    format === 'psd' ||
    format === 'shoal' ||
    format === 'gif' ||
    format === 'apng' ||
    format === 'webm' ||
    format === 'spritesheet-atlas' ||
    format === 'png-sequence-zip' ||
    format === 'rig-json';

  const shareText = encodeURIComponent(`Created "${docName}" (${docWidth}×${docHeight}) in Shoal Studio`);
  const shareUrl = encodeURIComponent(window.location.href);

  const socialTargets = [
    { name: 'Share on X', href: `https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}` },
    { name: 'Share on LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}` },
    { name: 'Share on Pinterest', href: `https://pinterest.com/pin/create/button/?url=${shareUrl}&description=${shareText}` },
    { name: 'Share on Reddit', href: `https://www.reddit.com/submit?url=${shareUrl}&title=${shareText}` },
  ];

  return (
    <div role="dialog" aria-modal="true" aria-label="Universal Export Studio" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-2xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-lg shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold flex items-center gap-2">
            <FileImage className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Universal Export Studio — {EXPORT_FORMAT_META.length} Formats
          </h2>
          <button type="button" aria-label="Close export dialog" onClick={onClose} className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs overflow-y-auto">
          <div className="space-y-2.5">
            {categories.map((cat) => {
              const items = EXPORT_FORMAT_META.filter((m) => m.category === cat);
              return (
                <div key={cat} className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-text-dim)]">{cat}</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {items.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        data-testid={`export-format-${m.id}`}
                        onClick={() => setFormat(m.id)}
                        className={`px-2.5 py-2 rounded text-left cursor-pointer border transition-colors ${
                          format === m.id
                            ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)] shadow-sm'
                            : 'bg-[var(--ps-bg-control)] text-[var(--ps-text)] border-[var(--ps-border-subtle)] hover:bg-[var(--ps-bg-control-hover)]'
                        }`}
                      >
                        <div className="font-bold text-[11px] uppercase">.{m.ext}</div>
                        <div className={`text-[9px] truncate mt-0.5 ${format === m.id ? 'text-white/85' : 'text-[var(--ps-text-muted)]'}`}>
                          {m.label}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-2.5 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] flex items-center justify-between gap-3">
            <p className="text-[11px] text-[var(--ps-text-muted)]">{selectedMeta.description}</p>
            <span className="font-mono-num text-[10px] text-[var(--ps-text-dim)] shrink-0">
              {Math.round(docWidth * exportScale)}×{Math.round(docHeight * exportScale)}px
            </span>
          </div>

          {!isSpecialPackage && (
            <div className="p-2.5 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10.5px] text-[var(--ps-text-muted)]">Export Resolution Scale</span>
                <div className="flex items-center gap-1">
                  {[0.5, 1, 2, 3].map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setExportScale(sc)}
                      className={`px-2 py-0.5 rounded text-[10.5px] font-mono-num cursor-pointer ${
                        exportScale === sc
                          ? 'bg-[var(--ps-accent)] text-white font-semibold'
                          : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-white'
                      }`}
                    >
                      {sc}×
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 flex-wrap text-[10.5px]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trimTransparent}
                    onChange={(e) => setTrimTransparent(e.target.checked)}
                  />
                  <span>Trim Transparent Margins</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cropMarks}
                    onChange={(e) => setCropMarks(e.target.checked)}
                  />
                  <span>Print Bleed &amp; Crop Marks</span>
                </label>
                {cropMarks && (
                  <label className="flex items-center gap-1">
                    <span className="text-[var(--ps-text-muted)]">Bleed</span>
                    <input
                      type="number"
                      min={6}
                      max={64}
                      value={bleedPx}
                      onChange={(e) => setBleedPx(Math.max(6, Math.min(64, Number(e.target.value) || 18)))}
                      className="w-12 px-1 py-0.5 rounded bg-[var(--ps-bg-control)] font-mono-num text-right"
                    />
                    <span className="text-[var(--ps-text-dim)]">px</span>
                  </label>
                )}
              </div>
            </div>
          )}

          {selectedMeta.supportsQuality && (
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="text-[var(--ps-text-muted)]">Compression Quality</span>
                <span className="font-mono-num">{quality}%</span>
              </div>
              <input type="range" min={10} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full ps-slider" />
            </label>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onExportImage(format, quality / 100, {
                  scale: exportScale,
                  trimTransparent,
                  cropMarks,
                  bleedPx,
                })
              }
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export {docName}.{selectedMeta.ext}
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await onCopyToClipboard();
                if (ok) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }
              }}
              className="px-3 py-2.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy PNG'}</span>
            </button>
          </div>

          <div className="pt-3 border-t border-[var(--ps-border)] space-y-2">
            <div className="text-[11px] font-semibold text-[var(--ps-text-muted)] flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5" /> Publish &amp; Share to Social Platforms
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {socialTargets.map((s) => (
                <a
                  key={s.name}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-2 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-center text-[11px] font-medium transition-colors"
                >
                  {s.name}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 3. CLOUD PROJECTS & SECURE AUTH MODAL */
interface CloudModalProps {
  user: AuthUser | null;
  cloudProjects: CloudProjectSummary[];
  offlineProjects: CloudProjectSummary[];
  loading: boolean;
  onLogin: (email: string, password: string) => Promise<string | null>;
  onRegister: (name: string, email: string, password: string) => Promise<string | null>;
  onLogout: () => void;
  onSaveCloud: () => Promise<void>;
  onSaveOffline: () => Promise<void>;
  onOpenProject: (project: CloudProjectSummary) => Promise<void>;
  onDeleteProject: (project: CloudProjectSummary) => Promise<void>;
  onClose: () => void;
}

export const CloudModal: React.FC<CloudModalProps> = ({
  user,
  cloudProjects,
  offlineProjects,
  loading,
  onLogin,
  onRegister,
  onLogout,
  onSaveCloud,
  onSaveOffline,
  onOpenProject,
  onDeleteProject,
  onClose,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const err = authMode === 'login' ? await onLogin(email, password) : await onRegister(name, email, password);
    setSubmitting(false);
    if (err) setError(err);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Cloud Documents and Account" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-2xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#31A8FF]" /> Cloud Documents &amp; Offline Vault
          </h2>
          <button type="button" aria-label="Close cloud documents dialog" onClick={onClose} className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Optional Auth Account Banner */}
          {user ? (
            <div className="p-3 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold">{user.name}</div>
                <div className="text-[11px] text-[var(--ps-text-muted)]">{user.email} · Optional Cloud Sync Active</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSaveCloud}
                  disabled={loading}
                  className="px-3 py-1.5 rounded bg-[#1473e6] hover:bg-[#2680eb] text-white font-medium cursor-pointer disabled:opacity-50"
                >
                  Sync Current to Cloud
                </button>
                <button
                  type="button"
                  onClick={onSaveOffline}
                  className="px-3 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
                >
                  Save to Local Vault
                </button>
                <button
                  type="button"
                  aria-label="Sign out"
                  onClick={onLogout}
                  className="p-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-red-600/30 text-[var(--ps-text-muted)] hover:text-red-400 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">Local-First Studio (No Account Required)</div>
                  <div className="text-[11px] text-[var(--ps-text-muted)]">
                    Save unlimited documents locally on this device. Sign-in below is completely optional.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSaveOffline}
                  className="px-3 py-1.5 rounded bg-[#1473e6] hover:bg-[#2680eb] text-white font-semibold cursor-pointer"
                >
                  Save to Local Vault
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="p-3.5 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-[var(--ps-text-muted)]">
                    {authMode === 'login' ? 'Optional: Sign In for Cloud Backup' : 'Optional: Create Cloud Account'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode((m) => (m === 'login' ? 'register' : 'login'));
                      setError(null);
                    }}
                    className="text-[11px] text-[#31A8FF] hover:underline cursor-pointer"
                  >
                    {authMode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign in'}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {authMode === 'register' && (
                    <input
                      type="text"
                      required
                      placeholder="Display Name"
                      aria-label="Display Name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="px-2.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
                    />
                  )}
                  <input
                    type="email"
                    required
                    placeholder="Email address"
                    aria-label="Email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="px-2.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="Password (min 8 chars)"
                    aria-label="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="px-2.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
                  />
                </div>
                {error && <div className="text-[11px] text-red-400">{error}</div>}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? 'Authenticating...' : authMode === 'login' ? 'Sign In (Optional)' : 'Create Account'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Cloud Projects List */}
          {user && (
            <div className="space-y-2">
              <div className="font-semibold text-[11px] text-[var(--ps-text-muted)] flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-[#31A8FF]" /> Cloud Projects ({cloudProjects.length})
              </div>
              {cloudProjects.length === 0 ? (
                <div className="p-4 text-center text-[var(--ps-text-muted)] bg-[var(--ps-bg-app)] rounded border border-[var(--ps-border)]">
                  No cloud projects saved yet. Click &ldquo;Sync Current to Cloud&rdquo; above to back up your work.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {cloudProjects.map((p) => (
                    <div key={p.id} className="flex items-center gap-2.5 p-2 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)]">
                      <div className="w-14 h-10 rounded ps-checkerboard overflow-hidden shrink-0 border border-[var(--ps-border-subtle)]">
                        {p.thumbnail && <img src={p.thumbnail} alt="" className="w-full h-full object-cover" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{p.name}</div>
                        <div className="text-[10px] font-mono-num text-[var(--ps-text-muted)]">
                          {p.width}×{p.height} · {p.layerCount} layers · v{p.version}
                        </div>
                      </div>
                      <button type="button" onClick={() => onOpenProject(p)} className="px-2 py-1 rounded bg-[var(--ps-accent)] text-white text-[10px] cursor-pointer">
                        Open
                      </button>
                      <button type="button" aria-label={`Delete ${p.name}`} onClick={() => onDeleteProject(p)} className="p-1 text-[var(--ps-text-muted)] hover:text-red-400 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Offline IndexedDB Vault */}
          <div className="space-y-2">
            <div className="font-semibold text-[11px] text-[var(--ps-text-muted)] flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5" /> Local Device Vault ({offlineProjects.length})
            </div>
            {offlineProjects.length === 0 ? (
              <div className="p-4 text-center text-[var(--ps-text-muted)] bg-[var(--ps-bg-app)] rounded border border-[var(--ps-border)]">
                No local projects stored on this device yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {offlineProjects.map((p) => (
                  <div key={p.id} className="flex items-center gap-2.5 p-2 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)]">
                    <div className="w-14 h-10 rounded ps-checkerboard overflow-hidden shrink-0 border border-[var(--ps-border-subtle)]">
                      {p.thumbnail && <img src={p.thumbnail} alt="" className="w-full h-full object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{p.name}</div>
                      <div className="text-[10px] font-mono-num text-[var(--ps-text-muted)]">
                        {p.width}×{p.height} · {p.layerCount} layers
                      </div>
                    </div>
                    <button type="button" onClick={() => onOpenProject(p)} className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[10px] cursor-pointer">
                      Open
                    </button>
                    <button type="button" aria-label={`Delete offline ${p.name}`} onClick={() => onDeleteProject(p)} className="p-1 text-[var(--ps-text-muted)] hover:text-red-400 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* 4. SHARED WORKSPACE SWITCHER & OPTIONAL SIGN-IN MODAL */
interface CollabModalProps {
  workspaceMode: 'personal' | 'shared';
  workspaceCode: string | null;
  workspaceName: string;
  connected: boolean;
  userName: string;
  peerCount: number;
  user: AuthUser | null;
  savedWorkspaces: SavedSharedWorkspace[];
  onCreateSharedWorkspace: (name: string, displayName: string) => Promise<string | null>;
  onJoinSharedWorkspace: (code: string, displayName: string) => Promise<string | null>;
  onTogglePinSavedWorkspace: (code: string) => void;
  onRemoveSavedWorkspace: (code: string) => void;
  onSwitchToPersonal: () => void;
  onSyncWorkspaceSnapshot: () => Promise<void>;
  onLogin: (email: string, password: string) => Promise<string | null>;
  onRegister: (name: string, email: string, password: string) => Promise<string | null>;
  onLogout: () => void;
  onClose: () => void;
}

export const CollabModal: React.FC<CollabModalProps> = ({
  workspaceMode,
  workspaceCode,
  workspaceName,
  connected,
  userName,
  peerCount,
  user,
  savedWorkspaces,
  onCreateSharedWorkspace,
  onJoinSharedWorkspace,
  onTogglePinSavedWorkspace,
  onRemoveSavedWorkspace,
  onSwitchToPersonal,
  onSyncWorkspaceSnapshot,
  onLogin,
  onRegister,
  onLogout,
  onClose,
}) => {
  const [draftName, setDraftName] = useState(user?.name || userName);
  const [newWsName, setNewWsName] = useState(workspaceName || 'Team Design Session');
  const [joinCode, setJoinCode] = useState(workspaceCode || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Collapsible Optional Sign-In for Verified Shared Workspace Identity
  const [showOptionalAuth, setShowOptionalAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const inviteUrl = workspaceCode
    ? `${window.location.origin}${window.location.pathname}?workspace=${encodeURIComponent(workspaceCode)}`
    : '';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const err = await onCreateSharedWorkspace(newWsName.trim() || 'Team Workspace', draftName.trim() || 'Guest Designer');
    setBusy(false);
    if (err) setError(err);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) {
      setError('Enter an 8-character workspace code (e.g. ABCD-1234).');
      return;
    }
    setError(null);
    setBusy(true);
    const err = await onJoinSharedWorkspace(cleaned, draftName.trim() || 'Guest Designer');
    setBusy(false);
    if (err) setError(err);
  };

  const handleOptionalAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setBusy(true);
    const err = authMode === 'login' ? await onLogin(authEmail, authPassword) : await onRegister(authName, authEmail, authPassword);
    setBusy(false);
    if (err) setAuthError(err);
    else setShowOptionalAuth(false);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Workspace Switcher and Collaboration" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-lg bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold flex items-center gap-2">
            <Users className="w-4 h-4 text-[#31A8FF]" /> Workspace Switcher — Personal &amp; Shared
          </h2>
          <button type="button" aria-label="Close workspace dialog" onClick={onClose} className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs overflow-y-auto">
          {/* Active Workspace Cards */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSwitchToPersonal}
              className={`p-3 rounded border text-left transition cursor-pointer ${
                workspaceMode === 'personal'
                  ? 'border-[#31A8FF] bg-[var(--ps-accent-soft)]'
                  : 'border-[var(--ps-border)] bg-[var(--ps-bg-app)] hover:bg-[var(--ps-bg-control)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">Personal Workspace</span>
                {workspaceMode === 'personal' && <span className="text-[10px] text-[#31A8FF] font-semibold">Active</span>}
              </div>
              <p className="text-[10px] text-[var(--ps-text-muted)] mt-1">
                Private solo editing on this device. No sign-in needed.
              </p>
            </button>

            <div
              className={`p-3 rounded border text-left ${
                workspaceMode === 'shared'
                  ? 'border-[#31A8FF] bg-[var(--ps-accent-soft)]'
                  : 'border-[var(--ps-border)] bg-[var(--ps-bg-app)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">Shared Workspace</span>
                {workspaceMode === 'shared' && (
                  <span className="text-[10px] text-emerald-400 font-semibold">
                    {connected ? `Live (${peerCount + 1})` : 'Connecting'}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-[var(--ps-text-muted)] mt-1 font-mono-num">
                {workspaceMode === 'shared' && workspaceCode ? `Code: ${workspaceCode}` : 'Create or join via share code'}
              </p>
            </div>
          </div>

          {/* Active Shared Code Banner */}
          {workspaceMode === 'shared' && workspaceCode && (
            <div className="p-3 rounded bg-[#001E36]/70 border border-[#31A8FF]/50 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] text-[#8ecbff] uppercase tracking-wider">Share this code with teammates</div>
                  <div className="text-lg font-bold font-mono-num text-white tracking-widest mt-0.5">{workspaceCode}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(workspaceCode);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="px-2.5 py-1.5 rounded bg-[#1473e6] hover:bg-[#2680eb] text-white font-semibold cursor-pointer"
                  >
                    {copiedCode ? 'Copied Code' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(inviteUrl);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 1800);
                    }}
                    className="px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
                  >
                    {copiedLink ? 'Copied Link' : 'Copy Link'}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-[#31A8FF]/25">
                <button
                  type="button"
                  onClick={onSyncWorkspaceSnapshot}
                  className="px-2.5 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] cursor-pointer"
                >
                  Push Canvas Snapshot to Shared Workspace
                </button>
                <button
                  type="button"
                  onClick={onSwitchToPersonal}
                  className="text-[11px] text-amber-300 hover:underline cursor-pointer"
                >
                  Leave &amp; Return to Personal
                </button>
              </div>
            </div>
          )}

          {/* Display Name */}
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--ps-text-muted)]">Your Display Name in Shared Workspace</span>
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="e.g. Alex (Guest)"
              className="w-full px-2.5 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
            />
          </label>

          {/* Create OR Join by Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <form onSubmit={handleCreate} className="p-3 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
              <div className="font-semibold">Create New Shared Workspace</div>
              <input
                type="text"
                aria-label="New shared workspace name"
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="Workspace Name"
                className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-1.5 rounded bg-[#1473e6] hover:bg-[#2680eb] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Creating...' : 'Create & Get Share Code'}
              </button>
            </form>

            <form onSubmit={handleJoin} className="p-3 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
              <div className="font-semibold">Join Existing by Code</div>
              <input
                type="text"
                aria-label="Workspace invite code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX"
                className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded font-mono-num uppercase tracking-wider"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Joining...' : 'Switch to Shared Workspace'}
              </button>
            </form>
          </div>

          {error && <div className="p-2 rounded bg-red-500/15 text-red-300 text-[11px]">{error}</div>}

          {/* Saved & Previous Shared Workspaces History */}
          <div data-testid="saved-shared-workspaces" className="space-y-2 pt-2 border-t border-[var(--ps-border)]">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[11px] text-[var(--ps-text)]">
                Saved Shared Workspaces ({savedWorkspaces.length})
              </span>
              <span className="text-[10px] text-[var(--ps-text-dim)]">
                Auto-saved locally for 1-click rejoin
              </span>
            </div>

            {savedWorkspaces.length === 0 ? (
              <div className="p-3 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] text-[11px] text-[var(--ps-text-muted)] text-center">
                Any shared workspace you create or join is saved right here so you can reopen old rooms anytime.
              </div>
            ) : (
              <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
                {savedWorkspaces.map((ws) => {
                  const isCurrent = workspaceMode === 'shared' && workspaceCode === ws.code;
                  return (
                    <div
                      key={ws.code}
                      data-testid={`saved-workspace-${ws.code}`}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded border transition-colors ${
                        isCurrent
                          ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent-bright)]'
                          : 'bg-[var(--ps-bg-app)] border-[var(--ps-border-subtle)] hover:border-[var(--ps-border)]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[11.5px] truncate">{ws.name}</span>
                          {ws.pinned && <Pin className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
                          {isCurrent && (
                            <span className="text-[9.5px] text-emerald-400 font-semibold shrink-0">Active</span>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--ps-text-muted)] font-mono-num flex items-center gap-2">
                          <span>{ws.code}</span>
                          <span>·</span>
                          <span>{formatWorkspaceLastVisited(ws.lastVisitedAt)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busy || isCurrent}
                          onClick={async () => {
                            setError(null);
                            setBusy(true);
                            const err = await onJoinSharedWorkspace(
                              ws.code,
                              draftName.trim() || ws.displayName || 'Guest Designer',
                            );
                            setBusy(false);
                            if (err) setError(err);
                          }}
                          className="px-2.5 py-1 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] disabled:opacity-45 text-white text-[10.5px] font-medium cursor-pointer"
                        >
                          {isCurrent ? 'Open' : 'Rejoin'}
                        </button>
                        <button
                          type="button"
                          title={ws.pinned ? 'Unpin workspace' : 'Pin workspace to top'}
                          aria-label={ws.pinned ? `Unpin ${ws.name}` : `Pin ${ws.name}`}
                          onClick={() => onTogglePinSavedWorkspace(ws.code)}
                          className={`p-1 rounded cursor-pointer ${
                            ws.pinned
                              ? 'text-amber-400 bg-amber-500/15'
                              : 'text-[var(--ps-text-muted)] hover:text-white hover:bg-[var(--ps-bg-control)]'
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Remove from saved list"
                          aria-label={`Remove ${ws.name}`}
                          onClick={() => onRemoveSavedWorkspace(ws.code)}
                          className="p-1 rounded text-[var(--ps-text-muted)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Optional Account Identity (strictly optional) */}
          <div className="pt-2 border-t border-[var(--ps-border)] space-y-2">
            {user ? (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--ps-text-muted)]">
                  Signed in as <strong className="text-[var(--ps-text)]">{user.name}</strong> ({user.email})
                </span>
                <button type="button" onClick={onLogout} className="text-red-400 hover:underline cursor-pointer">
                  Sign Out
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--ps-text-muted)]">
                    Sign-in is optional — only needed to attach an account to shared workspaces.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowOptionalAuth((v) => !v)}
                    className="text-[11px] text-[#31A8FF] hover:underline shrink-0 ml-2 cursor-pointer"
                  >
                    {showOptionalAuth ? 'Hide Sign In' : 'Optional Sign In'}
                  </button>
                </div>

                {showOptionalAuth && (
                  <form onSubmit={handleOptionalAuth} className="p-3 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{authMode === 'login' ? 'Sign In' : 'Register'}</span>
                      <button
                        type="button"
                        onClick={() => setAuthMode((m) => (m === 'login' ? 'register' : 'login'))}
                        className="text-[10px] text-[#31A8FF] hover:underline cursor-pointer"
                      >
                        {authMode === 'login' ? 'Create account' : 'Have an account? Sign in'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {authMode === 'register' && (
                        <input
                          type="text"
                          required
                          placeholder="Name"
                          value={authName}
                          onChange={(e) => setAuthName(e.target.value)}
                          className="px-2 py-1 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
                        />
                      )}
                      <input
                        type="email"
                        required
                        placeholder="Email"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        className="px-2 py-1 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
                      />
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder="Password (8+ chars)"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="px-2 py-1 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
                      />
                    </div>
                    {authError && <div className="text-[10px] text-red-400">{authError}</div>}
                    <button type="submit" disabled={busy} className="px-3 py-1 rounded bg-[#1473e6] text-white font-semibold cursor-pointer">
                      {authMode === 'login' ? 'Sign In' : 'Create Account'}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* 5. KEYBOARD SHORTCUTS & TOOLBAR CUSTOMIZER MODAL */
interface ShortcutsModalProps {
  shortcuts: ShortcutBinding[];
  visibleTools: ToolId[];
  initialTab?: 'shortcuts' | 'toolbar';
  onUpdateShortcuts: (next: ShortcutBinding[]) => void;
  onUpdateVisibleTools: (next: ToolId[]) => void;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  shortcuts,
  visibleTools,
  initialTab = 'shortcuts',
  onUpdateShortcuts,
  onUpdateVisibleTools,
  onClose,
}) => {
  const [tab, setTab] = useState<'shortcuts' | 'toolbar'>(initialTab);
  const [capturingAction, setCapturingAction] = useState<string | null>(null);
  const [conflictNote, setConflictNote] = useState<string | null>(null);

  const handleCaptureKey = (e: React.KeyboardEvent) => {
    if (!capturingAction) return;
    e.preventDefault();
    e.stopPropagation();
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;

    const candidate = {
      key: e.key.toLowerCase(),
      ctrl: e.ctrlKey || e.metaKey,
      shift: e.shiftKey,
      alt: e.altKey,
    };
    const conflict = findShortcutConflict(shortcuts, capturingAction, candidate);
    if (conflict) {
      setConflictNote(`Shortcut already assigned to "${conflict.label}".`);
      return;
    }
    setConflictNote(null);
    onUpdateShortcuts(
      shortcuts.map((s) => (s.action === capturingAction ? { ...s, ...candidate } : s)),
    );
    setCapturingAction(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts and Toolbar Customization"
      onKeyDown={handleCaptureKey}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="w-full max-w-xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden max-h-[82vh] flex flex-col">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-xs font-semibold flex items-center gap-1.5">
              <Keyboard className="w-4 h-4 text-[#31A8FF]" /> Shortcuts &amp; Toolbar
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTab('shortcuts')}
                className={`px-2 py-0.5 text-[11px] rounded cursor-pointer ${tab === 'shortcuts' ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'}`}
              >
                Keyboard Shortcuts
              </button>
              <button
                type="button"
                onClick={() => setTab('toolbar')}
                className={`px-2 py-0.5 text-[11px] rounded cursor-pointer ${tab === 'toolbar' ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'}`}
              >
                Customize Toolbar
              </button>
            </div>
          </div>
          <button type="button" aria-label="Close shortcuts dialog" onClick={onClose} className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 text-xs space-y-2">
          {tab === 'shortcuts' ? (
            <>
              {conflictNote && <div className="p-2 rounded bg-amber-500/15 text-amber-300 text-[11px]">{conflictNote}</div>}
              <div className="divide-y divide-[var(--ps-border)] border border-[var(--ps-border)] rounded bg-[var(--ps-bg-app)]">
                {shortcuts.map((s) => (
                  <div key={s.action} className="flex items-center justify-between px-3 py-1.5">
                    <div>
                      <span className="font-medium">{s.label}</span>
                      <span className="ml-2 text-[10px] text-[var(--ps-text-muted)] capitalize">{s.category}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCapturingAction(s.action);
                        setConflictNote(null);
                      }}
                      className={`px-2.5 py-1 rounded font-mono-num text-[11px] cursor-pointer ${
                        capturingAction === s.action
                          ? 'bg-[#1473e6] text-white'
                          : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)]'
                      }`}
                    >
                      {capturingAction === s.action ? 'Press any key...' : formatShortcut(s)}
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => onUpdateShortcuts(DEFAULT_SHORTCUTS)}
                  className="px-3 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
                >
                  Restore Default Shortcuts
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[11px] text-[var(--ps-text-muted)]">
                Toggle which tools appear in your left studio dock.
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {DEFAULT_TOOLBAR_ORDER.map((toolId) => {
                  const meta = TOOL_REGISTRY[toolId];
                  const enabled = visibleTools.includes(toolId);
                  return (
                    <label
                      key={toolId}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            if (e.target.checked) {
                              onUpdateVisibleTools([...visibleTools, toolId]);
                            } else if (visibleTools.length > 3) {
                              onUpdateVisibleTools(visibleTools.filter((t) => t !== toolId));
                            }
                          }}
                        />
                        <span>{meta.label}</span>
                      </span>
                      {meta.shortcut && <span className="font-mono-num text-[10px] text-[var(--ps-text-muted)]">{meta.shortcut}</span>}
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => onUpdateVisibleTools(DEFAULT_TOOLBAR_ORDER)}
                  className="px-3 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
                >
                  Restore Default Toolbar
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* 6. UNIFIED & GROUPED STUDIO SETTINGS CENTER */
export type PreferencesTabId = 'appearance' | 'cursors-import' | 'tablet' | 'performance' | 'shortcuts' | 'diagnostics';

interface PreferencesModalProps {
  theme: UITheme;
  locale: LocaleCode;
  cursorStyle: CursorStyle;
  colorWheelMode: ColorWheelMode;
  studioSettings: StudioUserSettings;
  tabletSettings: TabletSettings;
  workspaceLayout: WorkspaceLayoutState;
  showRulers: boolean;
  showGrid: boolean;
  memorySummary: string;
  initialTab?: PreferencesTabId;
  onChangeTheme: (t: UITheme) => void;
  onChangeLocale: (l: LocaleCode) => void;
  onChangeCursorStyle: (c: CursorStyle) => void;
  onChangeColorWheelMode: (m: ColorWheelMode) => void;
  onChangeStudioSettings: (patch: Partial<StudioUserSettings>) => void;
  onChangeTabletSettings: (patch: Partial<TabletSettings>) => void;
  onToggleFloatingBar: () => void;
  onToggleOptionsBar: () => void;
  onToggleRulers: () => void;
  onToggleGrid: () => void;
  onSwapWorkspaceSides: () => void;
  onResetWorkspaceLayout: () => void;
  onPurgeMemory: () => void;
  onOpenShortcuts: () => void;
  onOpenCustomizeToolbar: () => void;
  activeGpuBackend?: 'webgpu' | 'webgl2' | 'canvas2d';
  onClose: () => void;
}

const SHOAL_THEMES: Array<{
  id: UITheme;
  name: string;
  subtitle: string;
  app: string;
  canvas: string;
  panel: string;
  accent: string;
  textLight: boolean;
}> = [
  {
    id: 'dark',
    name: 'Shoal Midnight',
    subtitle: 'Slate charcoal & ocean sky',
    app: '#191b20',
    canvas: '#22252b',
    panel: '#252830',
    accent: '#38bdf8',
    textLight: true,
  },
  {
    id: 'darkest',
    name: 'Abyssal OLED',
    subtitle: 'True obsidian & seafoam teal',
    app: '#0a0c0e',
    canvas: '#121417',
    panel: '#14171b',
    accent: '#2dd4bf',
    textLight: true,
  },
  {
    id: 'tidal',
    name: 'Deep Reef',
    subtitle: 'Coastal navy & turquoise',
    app: '#0a1320',
    canvas: '#101c2b',
    panel: '#122133',
    accent: '#22d3ee',
    textLight: true,
  },
  {
    id: 'nordic',
    name: 'Nordic Frost',
    subtitle: 'Arctic slate & glacier blue',
    app: '#222732',
    canvas: '#2b313e',
    panel: '#2e3442',
    accent: '#7aa2ff',
    textLight: true,
  },
  {
    id: 'ember',
    name: 'Darkroom Amber',
    subtitle: 'Analog espresso & safelight gold',
    app: '#191411',
    canvas: '#231d19',
    panel: '#261f1b',
    accent: '#fbbf24',
    textLight: true,
  },
  {
    id: 'forest',
    name: 'Evergreen Studio',
    subtitle: 'Botanical pine & sage emerald',
    app: '#0f1714',
    canvas: '#16211d',
    panel: '#192621',
    accent: '#34d399',
    textLight: true,
  },
  {
    id: 'medium',
    name: 'Neutral Mid-Gray',
    subtitle: 'Reference colorist midtone',
    app: '#505155',
    canvas: '#454649',
    panel: '#5a5b5f',
    accent: '#60a5fa',
    textLight: true,
  },
  {
    id: 'light',
    name: 'Daylight Alabaster',
    subtitle: 'Crisp gallery daylight',
    app: '#ebeef2',
    canvas: '#d8dce2',
    panel: '#f6f8fa',
    accent: '#0284c7',
    textLight: false,
  },
  {
    id: 'obsidian-rose',
    name: 'Obsidian Rose',
    subtitle: 'Velvet graphite & warm rose copper',
    app: '#111015',
    canvas: '#191820',
    panel: '#1d1b24',
    accent: '#f43f5e',
    textLight: true,
  },
  {
    id: 'porcelain',
    name: 'Studio Porcelain',
    subtitle: 'Warm archival paper & cobalt ink',
    app: '#f1eee8',
    canvas: '#e3dfd7',
    panel: '#f9f7f3',
    accent: '#2563eb',
    textLight: false,
  },
];

const PREF_TABS: Array<{ id: PreferencesTabId; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'appearance', label: 'Appearance & UI', shortLabel: 'Appearance', icon: Palette },
  { id: 'cursors-import', label: 'Cursors & Import', shortLabel: 'Cursors', icon: Crosshair },
  { id: 'tablet', label: 'Tablet & Stylus', shortLabel: 'Tablet', icon: PenTool },
  { id: 'performance', label: 'Performance & RAM', shortLabel: 'Memory', icon: Cpu },
  { id: 'shortcuts', label: 'Shortcuts & Tools', shortLabel: 'Keys', icon: Keyboard },
  { id: 'diagnostics', label: 'Diagnostics', shortLabel: 'Logs', icon: Terminal },
];

export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  theme,
  locale,
  cursorStyle,
  colorWheelMode,
  studioSettings,
  tabletSettings,
  workspaceLayout,
  showRulers,
  showGrid,
  memorySummary,
  initialTab = 'appearance',
  onChangeTheme,
  onChangeLocale,
  onChangeCursorStyle,
  onChangeColorWheelMode,
  onChangeStudioSettings,
  onChangeTabletSettings,
  onToggleFloatingBar,
  onToggleOptionsBar,
  onToggleRulers,
  onToggleGrid,
  onSwapWorkspaceSides,
  onResetWorkspaceLayout,
  onPurgeMemory,
  onOpenShortcuts,
  onOpenCustomizeToolbar,
  activeGpuBackend = 'canvas2d',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<PreferencesTabId>(initialTab);
  const logs = getRecentLogs();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shoal Studio Settings"
      data-testid="studio-settings-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
    >
      <div className="w-full max-w-3xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-lg shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold flex items-center gap-2">
            <ShoalLogo size={18} />
            <span>Studio Settings &amp; Preferences</span>
          </h2>
          <button
            type="button"
            aria-label="Close studio settings"
            onClick={onClose}
            className="w-8 h-8 rounded flex items-center justify-center text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grouped Navigation + Content Split (Sidebar on Desktop, Compact Tabs on Mobile) */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          <nav
            aria-label="Settings categories"
            className="sm:w-44 shrink-0 bg-[var(--ps-bg-app)] border-b sm:border-b-0 sm:border-r border-[var(--ps-border)] p-2 flex sm:flex-col gap-1 overflow-x-auto"
          >
            {PREF_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`settings-tab-${tab.id}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-md text-[11.5px] font-medium flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--ps-accent)] text-white'
                      : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {/* TAB 1: APPEARANCE, WORKSPACE & MOBILE ERGONOMICS */}
            {activeTab === 'appearance' && (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold">Studio Theme Appearance</div>
                    <span className="text-[10px] text-[var(--ps-text-muted)]">Live preview</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SHOAL_THEMES.map((item) => {
                      const active = theme === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeTheme(item.id)}
                          className={`group rounded-md border p-2 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[var(--ps-accent-bright)] ring-2 ring-[var(--ps-accent)] bg-[var(--ps-accent-soft)]'
                              : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] hover:border-[var(--ps-text-muted)]'
                          }`}
                        >
                          <div
                            className="h-10 rounded border border-black/25 overflow-hidden flex flex-col mb-1.5"
                            style={{ backgroundColor: item.app }}
                          >
                            <div className="h-2 flex items-center px-1 gap-1" style={{ backgroundColor: item.app }}>
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.accent }} />
                              <span className="w-5 h-1 rounded-full opacity-35" style={{ backgroundColor: item.textLight ? '#fff' : '#000' }} />
                            </div>
                            <div className="flex-1 flex">
                              <div className="w-2 h-full" style={{ backgroundColor: item.panel }} />
                              <div className="flex-1 h-full flex items-center justify-center" style={{ backgroundColor: item.canvas }}>
                                <div className="w-5 h-3.5 rounded-[2px] border" style={{ borderColor: item.accent, backgroundColor: item.panel }} />
                              </div>
                              <div className="w-4 h-full p-0.5 flex flex-col gap-0.5" style={{ backgroundColor: item.panel }}>
                                <div className="h-1 rounded-full" style={{ backgroundColor: item.accent }} />
                                <div className="h-1 rounded-full opacity-25" style={{ backgroundColor: item.textLight ? '#fff' : '#000' }} />
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold truncate">{item.name}</span>
                            {active && <Check className="w-3.5 h-3.5 text-[var(--ps-accent-bright)] shrink-0" />}
                          </div>
                          <div className="text-[9.5px] text-[var(--ps-text-muted)] truncate">{item.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Interface Language & Default Color Wheel */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--ps-border)]">
                  <label className="space-y-1">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Globe className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" /> Interface Language
                    </span>
                    <select
                      id="locale-select"
                      value={locale}
                      onChange={(e) => onChangeLocale(e.target.value as LocaleCode)}
                      className="w-full px-2.5 py-2 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
                    >
                      {(Object.keys(LOCALE_LABELS) as LocaleCode[]).map((code) => (
                        <option key={code} value={code}>
                          {LOCALE_LABELS[code]} ({code.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Sliders className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" /> Default Color Wheel Mode
                    </span>
                    <select
                      aria-label="Default color wheel mode"
                      value={colorWheelMode}
                      onChange={(e) => onChangeColorWheelMode(e.target.value as ColorWheelMode)}
                      className="w-full px-2.5 py-2 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded"
                    >
                      <option value="hsv-triangle">HSV Rotating Ring + Upright Triangle</option>
                      <option value="hsv-square">HSV Ring + Saturation/Value Square</option>
                      <option value="ryb-painter">RYB Traditional Painter&apos;s Wheel</option>
                      <option value="polar-disc">Procreate Polar Color Disc</option>
                    </select>
                  </label>
                </div>

                {/* Desktop & Mobile Workspace Ergonomics */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--ps-border)]">
                  <div className="p-3 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                    <div className="font-semibold">Desktop Workspace Chrome</div>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-[var(--ps-text-muted)]">Floating Contextual Taskbar</span>
                      <input type="checkbox" checked={workspaceLayout.showFloatingBar} onChange={onToggleFloatingBar} />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-[var(--ps-text-muted)]">Top Tool Options Bar</span>
                      <input type="checkbox" checked={workspaceLayout.showOptionsBar} onChange={onToggleOptionsBar} />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-[var(--ps-text-muted)]">Canvas Rulers</span>
                      <input type="checkbox" checked={showRulers} onChange={onToggleRulers} />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-[var(--ps-text-muted)]">Pixel Grid</span>
                      <input type="checkbox" checked={showGrid} onChange={onToggleGrid} />
                    </label>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onSwapWorkspaceSides}
                        className="flex-1 py-1.5 px-2 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] font-medium cursor-pointer"
                      >
                        Toolbar: {workspaceLayout.toolbarSide === 'left' ? 'Left' : 'Right'} (Swap)
                      </button>
                      <button
                        type="button"
                        onClick={onResetWorkspaceLayout}
                        className="py-1.5 px-2.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] font-medium cursor-pointer"
                      >
                        Reset UI
                      </button>
                    </div>
                  </div>

                  <div className="p-3 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2.5">
                    <div className="font-semibold">Mobile Touch Ergonomics</div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-[var(--ps-text-muted)]">Thumb-Zone Undo / Edge Sliders Side</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['right', 'left'] as const).map((hand) => (
                          <button
                            key={hand}
                            type="button"
                            aria-pressed={studioSettings.mobileHandedness === hand}
                            onClick={() => onChangeStudioSettings({ mobileHandedness: hand })}
                            className={`py-1.5 px-2 rounded border text-[11px] font-medium cursor-pointer ${
                              studioSettings.mobileHandedness === hand
                                ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                                : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text)]'
                            }`}
                          >
                            {hand === 'right' ? 'Right-Handed' : 'Left-Handed'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="flex items-center justify-between cursor-pointer pt-1">
                      <span className="text-[var(--ps-text-muted)]">Side Edge Size &amp; Opacity Rail</span>
                      <input
                        type="checkbox"
                        checked={studioSettings.mobileEdgeSliders}
                        onChange={(e) => onChangeStudioSettings({ mobileEdgeSliders: e.target.checked })}
                      />
                    </label>
                    <p className="text-[10px] text-[var(--ps-text-dim)] leading-relaxed">
                      Right-handed places Undo/Redo &amp; edge scrubbers on the left thumb edge so your drawing hand never blocks them.
                    </p>
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: CURSORS & FILE IMPORT / DRAG-AND-DROP */}
            {activeTab === 'cursors-import' && (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold">Painting Cursor &amp; Crosshair Style</div>
                    <span className="text-[10px] text-[var(--ps-text-muted)]">Single live brush-shape cursor · Rotates with tablet tilt</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {CURSOR_STYLE_OPTIONS.map((opt) => {
                      const active = cursorStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeCursorStyle(opt.id)}
                          className={`rounded-lg border p-2 text-left transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                            active
                              ? 'border-[var(--ps-accent-bright)] ring-2 ring-[var(--ps-accent)] bg-[var(--ps-accent-soft)]'
                              : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] hover:border-[var(--ps-text-muted)]'
                          }`}
                        >
                          <svg viewBox="0 0 40 32" className="w-10 h-8 text-[var(--ps-text)]">
                            {opt.id === 'brush-tip-preview' && (
                              <g transform="translate(20 16) rotate(-25)">
                                <ellipse cx="0" cy="0" rx="13" ry="7" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.4" />
                                <circle cx="-3.5" cy="-1.2" r="2.4" fill="currentColor" fillOpacity="0.55" />
                                <circle cx="4" cy="1.5" r="2" fill="currentColor" fillOpacity="0.45" />
                              </g>
                            )}
                            {opt.id === 'brush-outline' && (
                              <g transform="translate(20 16) rotate(-25)">
                                <ellipse cx="0" cy="0" rx="13" ry="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                                <line x1="13" y1="0" x2="17" y2="0" stroke="currentColor" strokeWidth="1.2" />
                              </g>
                            )}
                            {opt.id === 'brush-outline-dot' && (
                              <g transform="translate(20 16) rotate(-25)">
                                <ellipse cx="0" cy="0" rx="13" ry="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                                <circle cx="0" cy="0" r="1.6" fill="currentColor" />
                              </g>
                            )}
                            {opt.id === 'brush-outline-cross' && (
                              <g transform="translate(20 16)">
                                <ellipse cx="0" cy="0" rx="12" ry="7" transform="rotate(-25)" fill="none" stroke="currentColor" strokeWidth="1.4" />
                                <line x1="-4" y1="0" x2="4" y2="0" stroke="currentColor" strokeWidth="1.1" />
                                <line x1="0" y1="-4" x2="0" y2="4" stroke="currentColor" strokeWidth="1.1" />
                              </g>
                            )}
                            {opt.id === 'brush-full-crosshair' && (
                              <g transform="translate(20 16)">
                                <line x1="-18" y1="0" x2="-8" y2="0" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
                                <line x1="8" y1="0" x2="18" y2="0" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
                                <line x1="0" y1="-14" x2="0" y2="-8" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
                                <line x1="0" y1="8" x2="0" y2="14" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
                                <circle cx="0" cy="0" r="8" fill="none" stroke="currentColor" strokeWidth="1.4" />
                              </g>
                            )}
                            {opt.id === 'triangle-nib' && (
                              <g transform="translate(20 16)">
                                <circle cx="0" cy="0" r="9" fill="none" stroke="currentColor" strokeWidth="1.1" strokeDasharray="2.5 2" opacity="0.7" />
                                <polygon points="0,0 11,-6 6.5,-11.5" fill="currentColor" />
                              </g>
                            )}
                            {opt.id === 'diamond-reticle' && (
                              <g transform="translate(20 16)">
                                <polygon points="0,-10 10,0 0,10 -10,0" fill="none" stroke="currentColor" strokeWidth="1.4" />
                                <circle cx="0" cy="0" r="1.5" fill="currentColor" />
                              </g>
                            )}
                            {opt.id === 'precise-crosshair' && (
                              <g transform="translate(20 16)">
                                <line x1="-11" y1="0" x2="-3" y2="0" stroke="currentColor" strokeWidth="1.3" />
                                <line x1="3" y1="0" x2="11" y2="0" stroke="currentColor" strokeWidth="1.3" />
                                <line x1="0" y1="-11" x2="0" y2="-3" stroke="currentColor" strokeWidth="1.3" />
                                <line x1="0" y1="3" x2="0" y2="11" stroke="currentColor" strokeWidth="1.3" />
                                <circle cx="0" cy="0" r="1" fill="currentColor" />
                              </g>
                            )}
                            {opt.id === 'minimal-dot' && (
                              <circle cx="20" cy="16" r="2.6" fill="currentColor" />
                            )}
                          </svg>
                          <span className="text-[10px] font-semibold text-center leading-tight">{opt.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Drag-and-Drop & Place Embedded Import Preferences */}
                <div className="space-y-3 pt-3 border-t border-[var(--ps-border)]">
                  <div className="font-semibold">File Import &amp; Drag-and-Drop Behavior</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                      <div className="text-[11px] font-medium text-[var(--ps-text-muted)]">Default Canvas Drop Action</div>
                      {(
                        [
                          ['place-layer', 'Place as New Layer(s)', 'Adds dropped images/PSD layers onto your current document'],
                          ['open-document', 'Open as New Document', 'Replaces the current document with the dropped file'],
                        ] as const
                      ).map(([val, title, desc]) => (
                        <button
                          key={val}
                          type="button"
                          aria-pressed={studioSettings.defaultDropBehavior === val}
                          onClick={() => onChangeStudioSettings({ defaultDropBehavior: val })}
                          className={`w-full p-2 rounded border text-left cursor-pointer ${
                            studioSettings.defaultDropBehavior === val
                              ? 'border-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]'
                              : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-control)]'
                          }`}
                        >
                          <div className="text-[11.5px] font-semibold">{title}</div>
                          <div className="text-[10px] text-[var(--ps-text-muted)]">{desc}</div>
                        </button>
                      ))}
                    </div>

                    <div className="p-3 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                      <div className="text-[11px] font-medium text-[var(--ps-text-muted)]">Placed Image Scaling Mode</div>
                      {(
                        [
                          ['fit', 'Fit Inside Canvas', 'Scales down oversized photos proportionally; keeps smaller assets crisp'],
                          ['fill', 'Fill Entire Canvas', 'Proportionally scales to cover canvas edges (cover fit)'],
                          ['original', 'Original 100% Pixels', 'Places at exact 1:1 native pixel resolution centered'],
                        ] as const
                      ).map(([val, title, desc]) => (
                        <button
                          key={val}
                          type="button"
                          aria-pressed={studioSettings.placeScaleMode === val}
                          onClick={() => onChangeStudioSettings({ placeScaleMode: val })}
                          className={`w-full p-2 rounded border text-left cursor-pointer ${
                            studioSettings.placeScaleMode === val
                              ? 'border-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]'
                              : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-control)]'
                          }`}
                        >
                          <div className="text-[11.5px] font-semibold">{title}</div>
                          <div className="text-[10px] text-[var(--ps-text-muted)]">{desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* TAB 3: TABLET, STYLUS & PRESSURE DYNAMICS */}
            {activeTab === 'tablet' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="font-semibold">Wacom, Apple Pencil &amp; Drawing Tablet Engine</div>
                  <span className="text-[10px] text-[var(--ps-text-muted)]">Pointer Events Pressure, Tilt &amp; Twist</span>
                </div>

                <div className="p-3 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-[var(--ps-text-muted)]">Stylus Pressure Response Curve</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          ['soft', 'Soft', 'Light touch reaches full width fast'],
                          ['linear', 'Linear', 'Direct 1:1 raw hardware pressure'],
                          ['firm', 'Firm', 'Requires heavier press for max size'],
                          ['s-curve', 'S-Curve', 'Fine taper ends with firm midtones'],
                        ] as Array<[PressureCurve, string, string]>
                      ).map(([curve, label, desc]) => (
                        <button
                          key={curve}
                          type="button"
                          aria-pressed={tabletSettings.pressureCurve === curve}
                          onClick={() => onChangeTabletSettings({ pressureCurve: curve })}
                          className={`p-2 rounded border text-left cursor-pointer ${
                            tabletSettings.pressureCurve === curve
                              ? 'border-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]'
                              : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-control)]'
                          }`}
                        >
                          <div className="font-semibold text-[11.5px]">{label}</div>
                          <div className="text-[9.5px] text-[var(--ps-text-muted)] mt-0.5">{desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block space-y-1 pt-2 border-t border-[var(--ps-border)]">
                    <div className="flex justify-between text-[11.5px]">
                      <span className="text-[var(--ps-text-muted)]">Minimum Taper Size at Lightest Pressure</span>
                      <span className="font-mono-num">{tabletSettings.minSizePercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={80}
                      value={tabletSettings.minSizePercent}
                      onChange={(e) => onChangeTabletSettings({ minSizePercent: Number(e.target.value) })}
                      className="w-full ps-slider"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--ps-border)]">
                    <label className="flex items-center justify-between p-2 rounded bg-[var(--ps-bg-control)] cursor-pointer">
                      <span>Pressure controls Brush Size</span>
                      <input
                        type="checkbox"
                        checked={tabletSettings.pressureSize}
                        onChange={(e) => onChangeTabletSettings({ pressureSize: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded bg-[var(--ps-bg-control)] cursor-pointer">
                      <span>Pressure controls Opacity / Flow</span>
                      <input
                        type="checkbox"
                        checked={tabletSettings.pressureOpacity}
                        onChange={(e) => onChangeTabletSettings({ pressureOpacity: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded bg-[var(--ps-bg-control)] cursor-pointer">
                      <span>Stylus Tilt rotates Bristle &amp; Roundness</span>
                      <input
                        type="checkbox"
                        checked={tabletSettings.tiltAngle}
                        onChange={(e) =>
                          onChangeTabletSettings({ tiltAngle: e.target.checked, tiltRoundness: e.target.checked })
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between p-2 rounded bg-[var(--ps-bg-control)] cursor-pointer">
                      <span>Touch Palm Rejection (Pen Priority)</span>
                      <input
                        type="checkbox"
                        checked={tabletSettings.palmRejection}
                        onChange={(e) => onChangeTabletSettings({ palmRejection: e.target.checked })}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: PERFORMANCE & COPY-ON-WRITE RAM ENGINE */}
            {activeTab === 'performance' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-semibold flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Copy-on-Write (CoW) Memory Engine
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--ps-text-muted)]">{memorySummary}</div>
                  </div>
                  <button
                    type="button"
                    onClick={onPurgeMemory}
                    className="px-3.5 py-2 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer shrink-0"
                  >
                    Purge RAM &amp; Caches Now
                  </button>
                </div>

                <div className="p-3.5 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Undo History RAM Budget</span>
                    <span className="font-mono-num text-[var(--ps-accent-bright)] font-semibold">
                      {studioSettings.historyRamBudgetMb} MB
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[64, 128, 192, 256, 512].map((mb) => (
                      <button
                        key={mb}
                        type="button"
                        aria-pressed={studioSettings.historyRamBudgetMb === mb}
                        onClick={() => onChangeStudioSettings({ historyRamBudgetMb: mb })}
                        className={`py-1.5 rounded border font-mono-num text-[11px] cursor-pointer ${
                          studioSettings.historyRamBudgetMb === mb
                            ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)] font-semibold'
                            : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text)]'
                        }`}
                      >
                        {mb} MB
                      </button>
                    ))}
                  </div>
                  <p className="text-[10.5px] text-[var(--ps-text-muted)] leading-relaxed">
                    Unmodified layers share zero-copy canvas references across history snapshots. When memory reaches your budget, oldest snapshots are trimmed automatically while preserving recent steps.
                  </p>
                </div>
                {/* Hardware GPU Compositor & Mobile Performance Mode */}
                <div className="p-3.5 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">Hardware GPU Acceleration</div>
                      <div className="text-[10.5px] text-[var(--ps-text-muted)]">
                        Active Renderer: <span className="font-mono-num uppercase text-[var(--ps-accent-bright)] font-semibold">{activeGpuBackend}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(
                      [
                        ['auto', 'Auto Hybrid', 'WebGPU → WebGL2 → 2D'],
                        ['webgpu', 'WebGPU', 'Next-gen WGSL shaders'],
                        ['webgl2', 'WebGL 2', 'Universal GPU shaders'],
                        ['canvas2d', 'Canvas 2D', 'Software compatibility'],
                      ] as const
                    ).map(([id, label, desc]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={studioSettings.gpuBackendPreference === id}
                        onClick={() => onChangeStudioSettings({ gpuBackendPreference: id })}
                        className={`p-2 rounded border text-left cursor-pointer ${
                          studioSettings.gpuBackendPreference === id
                            ? 'border-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]'
                            : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-control)]'
                        }`}
                      >
                        <div className="font-semibold text-[11px]">{label}</div>
                        <div className="text-[9.5px] text-[var(--ps-text-muted)]">{desc}</div>
                      </button>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-[var(--ps-border)] space-y-1.5">
                    <div className="font-semibold">Mobile Brush &amp; Canvas Scaling</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['adaptive', 'Adaptive 60fps', 'Auto-tunes brush dabs for locked 60fps on phones'],
                          ['high', 'Full Fidelity', 'Max bristles & impasto ridges (high-end devices)'],
                          ['battery', 'Battery Saver', 'Lower power draw for long sketching sessions'],
                        ] as const
                      ).map(([id, label, desc]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={studioSettings.mobilePerformanceMode === id}
                          onClick={() => onChangeStudioSettings({ mobilePerformanceMode: id })}
                          className={`p-2 rounded border text-left cursor-pointer ${
                            studioSettings.mobilePerformanceMode === id
                              ? 'border-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]'
                              : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-control)]'
                          }`}
                        >
                          <div className="font-semibold text-[11px]">{label}</div>
                          <div className="text-[9.5px] text-[var(--ps-text-muted)] leading-tight mt-0.5">{desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: SHORTCUTS & TOOLBAR CUSTOMIZATION */}
            {activeTab === 'shortcuts' && (
              <div className="space-y-3">
                <div className="font-semibold">Keyboard Shortcuts &amp; Left Toolbar Customization</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShortcuts();
                    }}
                    className="p-4 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] hover:border-[var(--ps-accent)] text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 font-semibold text-[12px]">
                      <Keyboard className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Keyboard Shortcuts Editor
                    </div>
                    <p className="text-[11px] text-[var(--ps-text-muted)]">
                      Rebind tools, Place Embedded (Shift+Ctrl+P), Stamp Visible (Shift+Alt+Ctrl+E), filters &amp; brush hotkeys.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCustomizeToolbar();
                    }}
                    className="p-4 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] hover:border-[var(--ps-accent)] text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 font-semibold text-[12px]">
                      <Sliders className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Customize Studio Toolbar
                    </div>
                    <p className="text-[11px] text-[var(--ps-text-muted)]">
                      Show, hide, or reorder any of the 32 painting, retouching, selection, and vector tools.
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 6: SESSION DIAGNOSTICS */}
            {activeTab === 'diagnostics' && (
              <div className="space-y-2">
                <div className="font-semibold text-[var(--ps-text-muted)]">Session Event Log ({logs.length})</div>
                <div className="max-h-64 overflow-y-auto bg-[var(--ps-bg-app)] border border-[var(--ps-border)] rounded p-2.5 font-mono-num text-[10.5px] space-y-1">
                  {logs.length === 0 ? (
                    <div className="text-[var(--ps-text-muted)]">No errors or warnings logged during this session.</div>
                  ) : (
                    logs.slice(-40).reverse().map((l, idx) => (
                      <div key={`${l.ts}_${idx}`} className="truncate">
                        <span className={l.level === 'ERROR' ? 'text-red-400' : l.level === 'WARN' ? 'text-amber-300' : 'text-[var(--ps-accent-bright)]'}>
                          [{l.level}]
                        </span>{' '}
                        <span className="text-[var(--ps-text-muted)]">{l.scope}:</span> {l.message}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex items-center justify-between shrink-0 text-[11px]">
          <span className="text-[var(--ps-text-muted)] hidden sm:inline">All preferences save automatically to this device.</span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
