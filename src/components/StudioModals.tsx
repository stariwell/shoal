import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  FileImage,
  Globe,
  HardDrive,
  Keyboard,
  LogOut,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  CloudProjectSummary,
  ExportFormat,
  LocaleCode,
  ShortcutBinding,
  ToolId,
  UITheme,
} from '../types/editor';
import { EXPORT_FORMAT_META } from '../engine/formats';
import { LOCALE_LABELS } from '../i18n/translations';
import { DEFAULT_SHORTCUTS, DEFAULT_TOOLBAR_ORDER, findShortcutConflict, formatShortcut } from '../engine/shortcuts';
import { TOOL_REGISTRY } from './Toolbar';
import { getRecentLogs } from '../utils/logger';
import { ShoalLogo } from './ShoalLogo';

import samplePavilionUrl from '../assets/images/sample_editorial_photo_1797175685409.jpg';
import sampleStillLifeUrl from '../assets/images/sample_studio_portrait_1797175685164.jpg';

/* 1. NEW DOCUMENT & TEMPLATES MODAL */
interface NewDocModalProps {
  onCreate: (opts: { name: string; width: number; height: number; dpi: number; bg: 'transparent' | 'white' | 'dark'; templateUrl?: string }) => void;
  onClose: () => void;
}

const DOC_PRESETS = [
  { label: 'Full HD 1080p', w: 1920, h: 1080, dpi: 72 },
  { label: 'Instagram Square', w: 1080, h: 1080, dpi: 72 },
  { label: 'Instagram / TikTok Story', w: 1080, h: 1920, dpi: 72 },
  { label: 'YouTube Thumbnail', w: 1280, h: 720, dpi: 72 },
  { label: 'X / LinkedIn Banner', w: 1500, h: 500, dpi: 72 },
  { label: 'A4 Print (300 ppi)', w: 2480, h: 3508, dpi: 300 },
];

export const NewDocModal: React.FC<NewDocModalProps> = ({ onCreate, onClose }) => {
  const [name, setName] = useState('Untitled-1');
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [dpi, setDpi] = useState(72);
  const [bg, setBg] = useState<'transparent' | 'white' | 'dark'>('transparent');

  return (
    <div role="dialog" aria-modal="true" aria-label="New Document" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-2xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <h2 className="text-xs font-semibold">New Document &amp; Social Presets</h2>
          <button type="button" aria-label="Close new document dialog" onClick={onClose} className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-5 gap-4">
          <div className="md:col-span-3 space-y-3">
            <div className="text-[11px] font-semibold text-[var(--ps-text-muted)]">Canvas Presets</div>
            <div className="grid grid-cols-2 gap-2">
              {DOC_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setWidth(p.w);
                    setHeight(p.h);
                    setDpi(p.dpi);
                    setName(p.label.replace(/[^a-zA-Z0-9]+/g, '_'));
                  }}
                  className="p-2.5 text-left rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] border border-[var(--ps-border-subtle)] cursor-pointer"
                >
                  <div className="text-xs font-medium">{p.label}</div>
                  <div className="text-[10px] font-mono-num text-[var(--ps-text-muted)] mt-0.5">
                    {p.w} × {p.h} px · {p.dpi} ppi
                  </div>
                </button>
              ))}
            </div>

            <div className="text-[11px] font-semibold text-[var(--ps-text-muted)] pt-1">Editorial Photo Starters</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onCreate({ name: 'Coastal_Pavilion', width: 1280, height: 720, dpi: 72, bg: 'dark', templateUrl: samplePavilionUrl })}
                className="group rounded overflow-hidden border border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] text-left cursor-pointer"
              >
                <img src={samplePavilionUrl} alt="Coastal Pavilion starter" className="w-full h-20 object-cover group-hover:scale-105 transition-transform" />
                <div className="p-1.5 text-[11px] font-medium truncate">Coastal Pavilion (16:9)</div>
              </button>
              <button
                type="button"
                onClick={() => onCreate({ name: 'Botanical_Still_Life', width: 1200, height: 900, dpi: 72, bg: 'dark', templateUrl: sampleStillLifeUrl })}
                className="group rounded overflow-hidden border border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] text-left cursor-pointer"
              >
                <img src={sampleStillLifeUrl} alt="Botanical Still Life starter" className="w-full h-20 object-cover group-hover:scale-105 transition-transform" />
                <div className="p-1.5 text-[11px] font-medium truncate">Ceramic Still Life (4:3)</div>
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onCreate({ name: name.trim() || 'Untitled-1', width: Math.max(16, Math.min(8192, width)), height: Math.max(16, Math.min(8192, height)), dpi, bg });
            }}
            className="md:col-span-2 bg-[var(--ps-bg-app)] border border-[var(--ps-border)] rounded p-3 space-y-3 flex flex-col justify-between"
          >
            <div className="space-y-2.5 text-xs">
              <div className="font-semibold">Preset Details</div>
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--ps-text-muted)]">Document Name</span>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--ps-text-muted)]">Width (px)</span>
                  <input type="number" min={16} max={8192} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded font-mono-num" />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--ps-text-muted)]">Height (px)</span>
                  <input type="number" min={16} max={8192} value={height} onChange={(e) => setHeight(Number(e.target.value))} className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded font-mono-num" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--ps-text-muted)]">Resolution (ppi)</span>
                <input type="number" min={72} max={600} value={dpi} onChange={(e) => setDpi(Number(e.target.value))} className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded font-mono-num" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--ps-text-muted)]">Background Contents</span>
                <select value={bg} onChange={(e) => setBg(e.target.value as any)} className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded">
                  <option value="transparent">Transparent</option>
                  <option value="white">White</option>
                  <option value="dark">Studio Dark (#1e1e1e)</option>
                </select>
              </label>
            </div>

            <button type="submit" className="w-full py-2 text-xs font-semibold rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white cursor-pointer">
              Create Document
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
  onExportImage: (format: ExportFormat, quality: number) => void;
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
  const [copied, setCopied] = useState(false);

  const selectedMeta = EXPORT_FORMAT_META.find((m) => m.id === format) || EXPORT_FORMAT_META[0];
  const categories = ['Project', 'Web', 'Print & Pro', 'Game & Icon', 'Vector'] as const;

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
            <FileImage className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Universal Export Studio — 12 Formats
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
              {docWidth}×{docHeight}px
            </span>
          </div>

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
              onClick={() => onExportImage(format, quality / 100)}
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
  onCreateSharedWorkspace: (name: string, displayName: string) => Promise<string | null>;
  onJoinSharedWorkspace: (code: string, displayName: string) => Promise<string | null>;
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
  onCreateSharedWorkspace,
  onJoinSharedWorkspace,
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
  onUpdateShortcuts: (next: ShortcutBinding[]) => void;
  onUpdateVisibleTools: (next: ToolId[]) => void;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  shortcuts,
  visibleTools,
  onUpdateShortcuts,
  onUpdateVisibleTools,
  onClose,
}) => {
  const [tab, setTab] = useState<'shortcuts' | 'toolbar'>('shortcuts');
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

/* 6. PREFERENCES, THEME, LOCALIZATION & DIAGNOSTICS MODAL */
interface PreferencesModalProps {
  theme: UITheme;
  locale: LocaleCode;
  onChangeTheme: (t: UITheme) => void;
  onChangeLocale: (l: LocaleCode) => void;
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
];

export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  theme,
  locale,
  onChangeTheme,
  onChangeLocale,
  onClose,
}) => {
  const logs = getRecentLogs();

  return (
    <div role="dialog" aria-modal="true" aria-label="Shoal Themes and Studio Settings" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-2xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold flex items-center gap-2">
            <ShoalLogo size={18} />
            <span>Shoal Themes, Language &amp; Studio Settings</span>
          </h2>
          <button type="button" aria-label="Close preferences dialog" onClick={onClose} className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs overflow-y-auto">
          {/* 8 Stunning Curated Studio Themes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-semibold">Studio Theme Appearance</div>
              <span className="text-[10px] text-[var(--ps-text-muted)]">Click any theme for live studio preview</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                    {/* Miniature Studio UI Swatch Preview */}
                    <div
                      className="h-12 rounded border border-black/25 overflow-hidden flex flex-col mb-2"
                      style={{ backgroundColor: item.app }}
                    >
                      <div className="h-2.5 flex items-center px-1 gap-1" style={{ backgroundColor: item.app }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: item.accent }} />
                        <span className="w-5 h-1 rounded-full opacity-35" style={{ backgroundColor: item.textLight ? '#fff' : '#000' }} />
                      </div>
                      <div className="flex-1 flex">
                        <div className="w-2.5 h-full" style={{ backgroundColor: item.panel }} />
                        <div className="flex-1 h-full flex items-center justify-center" style={{ backgroundColor: item.canvas }}>
                          <div className="w-6 h-4 rounded-[2px] border" style={{ borderColor: item.accent, backgroundColor: item.panel }} />
                        </div>
                        <div className="w-5 h-full p-0.5 flex flex-col gap-0.5" style={{ backgroundColor: item.panel }}>
                          <div className="h-1 rounded-full" style={{ backgroundColor: item.accent }} />
                          <div className="h-1 rounded-full opacity-25" style={{ backgroundColor: item.textLight ? '#fff' : '#000' }} />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold truncate">{item.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[var(--ps-accent-bright)] shrink-0" />}
                    </div>
                    <div className="text-[10px] text-[var(--ps-text-muted)] truncate mt-0.5">{item.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language / Localization Selector */}
          <div className="space-y-1.5 pt-1 border-t border-[var(--ps-border)]">
            <label className="flex items-center gap-1.5 font-semibold" htmlFor="locale-select">
              <Globe className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" /> Interface Language
            </label>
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
          </div>

          {/* Structured Client Log Viewer */}
          <div className="space-y-1.5 pt-2 border-t border-[var(--ps-border)]">
            <div className="font-semibold text-[var(--ps-text-muted)]">Session Event Log ({logs.length})</div>
            <div className="max-h-24 overflow-y-auto bg-[var(--ps-bg-app)] border border-[var(--ps-border)] rounded p-2 font-mono-num text-[10px] space-y-1">
              {logs.length === 0 ? (
                <div className="text-[var(--ps-text-muted)]">No errors or warnings logged.</div>
              ) : (
                logs.slice(-20).reverse().map((l, idx) => (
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

          <div className="flex justify-end">
            <button type="button" onClick={onClose} className="px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer">
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
