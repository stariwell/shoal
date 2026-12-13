import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, Search, Sparkles, CornerDownLeft, X } from 'lucide-react';

export interface CommandPaletteItem {
  id: string;
  label: string;
  category: string;
  keywords?: string;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  commands: CommandPaletteItem[];
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  commands,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 24);
    const tokens = q.split(/\s+/);
    return commands
      .map((cmd) => {
        const hay = `${cmd.label} ${cmd.category} ${cmd.keywords || ''} ${cmd.shortcut || ''}`.toLowerCase();
        const allMatch = tokens.every((t) => hay.includes(t));
        if (!allMatch) return null;
        const startsBoost = cmd.label.toLowerCase().startsWith(q) ? 3 : cmd.label.toLowerCase().includes(q) ? 2 : 1;
        return { cmd, score: startsBoost };
      })
      .filter((x): x is { cmd: CommandPaletteItem; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.cmd)
      .slice(0, 32);
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const execute = (item?: CommandPaletteItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-start justify-center pt-[12vh] bg-black/55 backdrop-blur-[2px] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Shoal Command Palette"
    >
      <div className="shoal-glass w-full max-w-xl rounded-xl overflow-hidden text-[var(--ps-text)]">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--ps-border-subtle)]">
          <Search className="w-4 h-4 text-[var(--ps-accent-bright)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                execute(filtered[selectedIndex]);
              }
            }}
            placeholder="Search tools, filters, themes, workspace presets, export formats..."
            className="w-full bg-transparent text-[13px] outline-none placeholder:text-[var(--ps-text-dim)]"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]"
            aria-label="Close Command Palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[54vh] overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] text-[var(--ps-text-muted)]">
              No matching commands for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => execute(item)}
                  className={`w-full px-4 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                    active
                      ? 'bg-[var(--ps-accent)] text-white'
                      : 'text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Sparkles
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-white/90' : 'text-[var(--ps-accent-bright)]'
                      }`}
                    />
                    <span className="text-[12px] font-medium truncate">{item.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
                      }`}
                    >
                      {item.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.shortcut && (
                      <kbd
                        className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded border ${
                          active
                            ? 'border-white/30 bg-white/15 text-white'
                            : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] text-[var(--ps-text-muted)]'
                        }`}
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-white/80" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)]/70 flex items-center justify-between text-[10px] text-[var(--ps-text-dim)]">
          <span className="flex items-center gap-1.5">
            <Command className="w-3 h-3" />
            <span>Instant command launcher — zero menu hunting</span>
          </span>
          <span className="font-mono-num">↑↓ navigate · Enter run · Esc close</span>
        </div>
      </div>
    </div>
  );
};
