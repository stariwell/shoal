import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MousePointer2,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  MCP_PROTOCOL_VERSION,
  MCP_STUDIO_TOOLS,
  buildMcpClientConfigJson,
  type McpAuditEntry,
  type McpUserConfig,
} from '../engine/mcpProtocol';

interface McpSettingsModalProps {
  config: McpUserConfig;
  endpointUrl: string | null;
  bearerToken: string | null;
  bridgeConnected: boolean;
  busy: boolean;
  lastError: string | null;
  auditLog: McpAuditEntry[];
  onToggleEnabled: (enabled: boolean) => Promise<void>;
  onUpdateConfig: (patch: Partial<McpUserConfig>) => Promise<void>;
  onRotateToken: () => Promise<void>;
  onRevokeSession: () => Promise<void>;
  onClearAuditLog: () => void;
  onClose: () => void;
}

export const McpSettingsModal: React.FC<McpSettingsModalProps> = ({
  config,
  endpointUrl,
  bearerToken,
  bridgeConnected,
  busy,
  lastError,
  auditLog,
  onToggleEnabled,
  onUpdateConfig,
  onRotateToken,
  onRevokeSession,
  onClearAuditLog,
  onClose,
}) => {
  const [revealToken, setRevealToken] = useState(false);
  const [copiedField, setCopiedField] = useState<'url' | 'token' | 'json' | null>(null);
  const [activeTab, setActiveTab] = useState<'connection' | 'tools' | 'activity'>('connection');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCopy = async (text: string, field: 'url' | 'token' | 'json') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((curr) => (curr === field ? null : curr)), 1600);
    } catch {
      // ignore clipboard errors in restricted iframes
    }
  };

  const maskedToken = bearerToken
    ? `${bearerToken.slice(0, 8)}••••••••••••••••••••••••${bearerToken.slice(-6)}`
    : '';

  const clientConfigJson =
    endpointUrl && bearerToken
      ? buildMcpClientConfigJson(endpointUrl, bearerToken, config.serverLabel)
      : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MCP Server Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
    >
      <div className="shoal-modal w-full max-w-2xl max-h-[88dvh] rounded-xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Server className="w-4 h-4 text-[var(--ps-accent-bright)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[var(--ps-text)] truncate">
                MCP Server Settings (Model Context Protocol {MCP_PROTOCOL_VERSION})
              </h2>
              <p className="text-[10.5px] text-[var(--ps-text-muted)] truncate">
                Private per-user MCP server to let an external client pilot studio tools &amp; a live virtual cursor
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close MCP Server Settings"
            onClick={onClose}
            className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Owner-Only Isolation Guarantee Banner */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-app)] border-b border-[var(--ps-border)] flex items-start gap-2.5 shrink-0">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-[11px] leading-snug text-[var(--ps-text-muted)]">
            <span className="font-semibold text-[var(--ps-text)]">Strict Owner-Only Isolation:</span>{' '}
            MCP is disabled by default for every user. Your endpoint URL, bearer token, and settings live only in
            your own browser session—other users who join this app or a shared workspace never see your settings
            or gain access to your MCP bridge.
          </div>
        </div>

        {/* Master Enable Toggle + Tabs */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <button
              type="button"
              role="switch"
              aria-checked={config.enabled}
              disabled={busy}
              onClick={() => void onToggleEnabled(!config.enabled)}
              className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer border ${
                config.enabled
                  ? 'bg-emerald-500 border-emerald-400'
                  : 'bg-[var(--ps-bg-control)] border-[var(--ps-border)]'
              } ${busy ? 'opacity-60' : ''}`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  config.enabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
            <div className="text-xs">
              <span className="font-semibold text-[var(--ps-text)]">
                {config.enabled ? 'MCP Server Enabled (Private Session)' : 'MCP Server Disabled'}
              </span>
              {config.enabled && (
                <span className="ml-2 text-[10.5px] text-[var(--ps-text-muted)]">
                  {bridgeConnected ? '• Bridge ready' : '• Connecting bridge...'}
                </span>
              )}
            </div>
          </label>

          <div className="flex items-center gap-1 bg-[var(--ps-bg-app)] p-0.5 rounded-lg border border-[var(--ps-border)]">
            {(
              [
                { id: 'connection', label: 'Connection & Permissions' },
                { id: 'tools', label: `Tools (${MCP_STUDIO_TOOLS.length})` },
                { id: 'activity', label: `Activity (${auditLog.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[var(--ps-accent)] text-white'
                    : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 space-y-4 overflow-y-auto flex-1 min-h-0">
          {lastError && (
            <div className="px-3 py-2 rounded-lg border border-red-500/40 bg-red-500/10 text-red-200 text-xs">
              {lastError}
            </div>
          )}

          {activeTab === 'connection' && (
            <>
              {/* Granular Tool & Virtual Cursor Permissions */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-text-muted)]">
                  Studio Capabilities &amp; Virtual Cursor
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        key: 'allowVirtualCursor',
                        title: 'Virtual Cursor Pilot',
                        desc: 'Allow MCP client to move & press its own visible studio cursor',
                      },
                      {
                        key: 'showVirtualCursorOverlay',
                        title: 'Show Virtual Cursor on Canvas',
                        desc: 'Render the live MCP pointer, brush size ring & action label',
                      },
                      {
                        key: 'allowCanvasMutations',
                        title: 'Drawing, Painting & Shapes',
                        desc: 'Allow brushes, strokes, vector shapes, text, and ColorDrop fills',
                      },
                      {
                        key: 'allowLayerManagement',
                        title: 'Layer Management',
                        desc: 'Create, switch, toggle visibility/Reference/Assist, or clear layers',
                      },
                      {
                        key: 'allowFilterTools',
                        title: 'Adjustments & Filters',
                        desc: 'Apply Bloom, Glitch, Halftone, Gaussian Blur, Hue/Sat, etc.',
                      },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[var(--ps-bg-app)] border border-[var(--ps-border)] cursor-pointer hover:border-[var(--ps-accent)]/60"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(config[item.key])}
                        onChange={(e) => void onUpdateConfig({ [item.key]: e.target.checked })}
                        className="mt-0.5 accent-[var(--ps-accent)]"
                      />
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-medium text-[var(--ps-text)]">{item.title}</div>
                        <div className="text-[10.5px] text-[var(--ps-text-muted)] leading-snug">{item.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Server Label */}
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[var(--ps-text-muted)]">
                  MCP Server Name (for your client config)
                </label>
                <input
                  type="text"
                  value={config.serverLabel}
                  maxLength={48}
                  onChange={(e) => void onUpdateConfig({ serverLabel: e.target.value })}
                  className="w-full max-w-xs px-2.5 py-1.5 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border)] text-xs text-[var(--ps-text)]"
                />
              </div>

              {/* Credentials Section */}
              {endpointUrl && bearerToken ? (
                <div className="space-y-3 p-3 rounded-lg bg-[var(--ps-bg-app)] border border-[var(--ps-border)]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-text)]">
                      <KeyRound className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" />
                      Your Private MCP Credentials
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onRotateToken()}
                        className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Rotate Token
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onRevokeSession()}
                        className="px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[10.5px] flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Revoke
                      </button>
                    </div>
                  </div>

                  {/* Endpoint URL */}
                  <div className="space-y-1">
                    <div className="text-[10.5px] text-[var(--ps-text-muted)]">Streamable HTTP MCP Endpoint</div>
                    <div className="flex items-center gap-1.5">
                      <code className="flex-1 px-2.5 py-1.5 rounded bg-black/35 border border-[var(--ps-border)] text-[11px] font-mono text-[var(--ps-text)] truncate">
                        {endpointUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopy(endpointUrl, 'url')}
                        className="px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedField === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy
                      </button>
                    </div>
                  </div>

                  {/* Bearer Token */}
                  <div className="space-y-1">
                    <div className="text-[10.5px] text-[var(--ps-text-muted)]">Private Bearer Token (Memory-Only)</div>
                    <div className="flex items-center gap-1.5">
                      <code className="flex-1 px-2.5 py-1.5 rounded bg-black/35 border border-[var(--ps-border)] text-[11px] font-mono text-[var(--ps-text)] truncate">
                        {revealToken ? bearerToken : maskedToken}
                      </code>
                      <button
                        type="button"
                        aria-label={revealToken ? 'Hide bearer token' : 'Reveal bearer token'}
                        onClick={() => setRevealToken((v) => !v)}
                        className="p-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer shrink-0"
                      >
                        {revealToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy(bearerToken, 'token')}
                        className="px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedField === 'token' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy
                      </button>
                    </div>
                  </div>

                  {/* Ready-to-paste MCP Client JSON */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] text-[var(--ps-text-muted)]">
                        MCP Client Config Snippet (Claude Desktop, Cursor, or any MCP client)
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(clientConfigJson, 'json')}
                        className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] flex items-center gap-1 cursor-pointer"
                      >
                        {copiedField === 'json' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        Copy JSON
                      </button>
                    </div>
                    <pre className="p-2.5 rounded bg-black/40 border border-[var(--ps-border)] text-[10.5px] font-mono text-[var(--ps-text)] overflow-x-auto leading-relaxed">
                      {revealToken
                        ? clientConfigJson
                        : buildMcpClientConfigJson(endpointUrl, maskedToken, config.serverLabel)}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-[var(--ps-bg-app)] border border-dashed border-[var(--ps-border)] text-center space-y-1.5">
                  <Lock className="w-5 h-5 text-[var(--ps-text-muted)] mx-auto" />
                  <div className="text-xs font-medium text-[var(--ps-text)]">No Active MCP Session</div>
                  <p className="text-[11px] text-[var(--ps-text-muted)] max-w-md mx-auto">
                    Turn on <span className="text-[var(--ps-text)] font-medium">MCP Server Enabled</span> above to
                    mint a private session URL and bearer token exclusive to your browser tab.
                  </p>
                </div>
              )}
            </>
          )}

          {activeTab === 'tools' && (
            <div className="space-y-2">
              <div className="text-[11px] text-[var(--ps-text-muted)]">
                Every tool exposed via JSON-RPC <code className="text-[var(--ps-text)]">tools/list</code> and{' '}
                <code className="text-[var(--ps-text)]">tools/call</code> on your private MCP endpoint:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MCP_STUDIO_TOOLS.map((tool) => (
                  <div
                    key={tool.name}
                    className="p-2.5 rounded-lg bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-1"
                  >
                    <div className="flex items-center gap-1.5">
                      <MousePointer2 className="w-3 h-3 text-[var(--ps-accent-bright)] shrink-0" />
                      <code className="text-[11.5px] font-semibold text-[var(--ps-text)] font-mono">
                        {tool.name}
                      </code>
                    </div>
                    <p className="text-[10.5px] text-[var(--ps-text-muted)] leading-snug">{tool.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'activity' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[var(--ps-text-muted)]">
                  Recent commands executed on your private MCP bridge
                </span>
                {auditLog.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAuditLog}
                    className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
                  >
                    Clear Log
                  </button>
                )}
              </div>
              {auditLog.length === 0 ? (
                <div className="p-6 rounded-lg bg-[var(--ps-bg-app)] border border-[var(--ps-border)] text-center text-xs text-[var(--ps-text-muted)]">
                  No MCP tool calls yet in this session.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {auditLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-3 py-2 rounded-lg bg-[var(--ps-bg-app)] border border-[var(--ps-border)] flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            entry.status === 'ok' ? 'bg-emerald-400' : 'bg-red-400'
                          }`}
                        />
                        <code className="font-mono text-[var(--ps-accent-bright)] shrink-0">{entry.tool}</code>
                        <span className="text-[var(--ps-text-muted)] truncate">{entry.summary}</span>
                      </div>
                      <span className="text-[10px] font-mono text-[var(--ps-text-muted)] shrink-0">
                        {entry.durationMs}ms
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <span className="text-[10.5px] text-[var(--ps-text-muted)]">
            Endpoint transport: Streamable HTTP JSON-RPC 2.0 + Private Owner WS Bridge
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-bright)] text-white text-xs font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
