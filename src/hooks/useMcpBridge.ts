import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_MCP_USER_CONFIG,
  checkMcpToolPermission,
  type McpAuditEntry,
  type McpBridgeCommand,
  type McpBridgeResult,
  type McpUserConfig,
  type McpVirtualCursorState,
} from '../engine/mcpProtocol';

const PREFS_STORAGE_KEY = 'shoal_mcp_prefs_v1';

/**
 * Loads ONLY non-secret user preferences (server label, granular permission flags, virtual cursor visibility).
 * SECURITY: Never stores `enabled` as true automatically or stores any Bearer token / sessionId in localStorage.
 * Every browser session starts with MCP disabled (or requires explicit opt-in) and mints a fresh private
 * owner-only token kept strictly in React memory.
 */
function loadSafeMcpPrefs(): McpUserConfig {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(PREFS_STORAGE_KEY) : null;
    if (!raw) return { ...DEFAULT_MCP_USER_CONFIG };
    const parsed = JSON.parse(raw) as Partial<McpUserConfig>;
    return {
      ...DEFAULT_MCP_USER_CONFIG,
      enabled: false, // Always OFF by default on load so no visitor inherits an active bridge
      ownerOnlyIsolation: true,
      allowVirtualCursor: parsed.allowVirtualCursor ?? DEFAULT_MCP_USER_CONFIG.allowVirtualCursor,
      allowCanvasMutations: parsed.allowCanvasMutations ?? DEFAULT_MCP_USER_CONFIG.allowCanvasMutations,
      allowLayerManagement: parsed.allowLayerManagement ?? DEFAULT_MCP_USER_CONFIG.allowLayerManagement,
      allowFilterTools: parsed.allowFilterTools ?? DEFAULT_MCP_USER_CONFIG.allowFilterTools,
      showVirtualCursorOverlay:
        parsed.showVirtualCursorOverlay ?? DEFAULT_MCP_USER_CONFIG.showVirtualCursorOverlay,
      serverLabel:
        typeof parsed.serverLabel === 'string' && parsed.serverLabel.trim()
          ? parsed.serverLabel.trim().slice(0, 48)
          : DEFAULT_MCP_USER_CONFIG.serverLabel,
    };
  } catch {
    return { ...DEFAULT_MCP_USER_CONFIG };
  }
}

function saveSafeMcpPrefs(config: McpUserConfig): void {
  try {
    if (typeof window === 'undefined') return;
    // Strip secrets & always persist enabled: false
    const safePrefs = {
      allowVirtualCursor: config.allowVirtualCursor,
      allowCanvasMutations: config.allowCanvasMutations,
      allowLayerManagement: config.allowLayerManagement,
      allowFilterTools: config.allowFilterTools,
      showVirtualCursorOverlay: config.showVirtualCursorOverlay,
      serverLabel: config.serverLabel,
    };
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(safePrefs));
  } catch {
    // Ignore storage quota errors
  }
}

export interface UseMcpBridgeOptions {
  onExecuteCommand: (
    command: McpBridgeCommand,
    setVirtualCursor: (updater: McpVirtualCursorState | ((prev: McpVirtualCursorState) => McpVirtualCursorState)) => void,
  ) => Promise<McpBridgeResult>;
}

export interface UseMcpBridgeReturn {
  config: McpUserConfig;
  sessionId: string | null;
  bearerToken: string | null;
  endpointUrl: string | null;
  bridgeConnected: boolean;
  busy: boolean;
  lastError: string | null;
  virtualCursor: McpVirtualCursorState;
  auditLog: McpAuditEntry[];
  setMcpEnabled: (enabled: boolean) => Promise<void>;
  updateConfig: (patch: Partial<McpUserConfig>) => Promise<void>;
  rotateToken: () => Promise<void>;
  revokeSession: () => Promise<void>;
  clearAuditLog: () => void;
  hideVirtualCursor: () => void;
}

const INITIAL_VIRTUAL_CURSOR: McpVirtualCursorState = {
  visible: false,
  x: 0,
  y: 0,
  pressed: false,
  tool: 'brush',
  color: '#38bdf8',
  brushSize: 18,
  label: 'MCP Pilot',
  updatedAt: 0,
};

export function useMcpBridge({ onExecuteCommand }: UseMcpBridgeOptions): UseMcpBridgeReturn {
  const [config, setConfig] = useState<McpUserConfig>(() => loadSafeMcpPrefs());
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [bearerToken, setBearerToken] = useState<string | null>(null);
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [virtualCursor, setVirtualCursor] = useState<McpVirtualCursorState>(INITIAL_VIRTUAL_CURSOR);
  const [auditLog, setAuditLog] = useState<McpAuditEntry[]>([]);

  const configRef = useRef(config);
  configRef.current = config;
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  const tokenRef = useRef(bearerToken);
  tokenRef.current = bearerToken;
  const onExecuteRef = useRef(onExecuteCommand);
  onExecuteRef.current = onExecuteCommand;
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const appendAudit = useCallback((entry: Omit<McpAuditEntry, 'id' | 'timestamp'>) => {
    setAuditLog((prev) => [
      {
        id: `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        ...entry,
      },
      ...prev.slice(0, 39),
    ]);
  }, []);

  const disconnectWs = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      try {
        ws.close(1000, 'MCP disabled');
      } catch {
        // ignore
      }
    }
    setBridgeConnected(false);
  }, []);

  const connectWs = useCallback(
    (sid: string, tok: string) => {
      disconnectWs();
      if (!sid || !tok || !configRef.current.enabled) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/mcp`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        // Authenticate strictly via in-band frame (never URL query string)
        ws.send(JSON.stringify({ type: 'mcp:auth', sessionId: sid, token: tok }));
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === 'mcp:ready' || msg.type === 'mcp:auth-ok') {
          setBridgeConnected(true);
          setLastError(null);
          return;
        }

        if (msg.type === 'mcp:command' && typeof msg.requestId === 'string' && typeof msg.tool === 'string') {
          const command: McpBridgeCommand = {
            requestId: msg.requestId,
            tool: msg.tool,
            args: (msg.args && typeof msg.args === 'object' ? msg.args : {}) as Record<string, unknown>,
          };
          const startedAt = performance.now();
          const perm = checkMcpToolPermission(command.tool, configRef.current);
          let result: McpBridgeResult;
          if (!perm.allowed) {
            result = {
              requestId: command.requestId,
              ok: false,
              error: perm.reason || 'Tool blocked by local MCP permission settings.',
            };
          } else {
            try {
              result = await onExecuteRef.current(command, setVirtualCursor);
            } catch (err) {
              result = {
                requestId: command.requestId,
                ok: false,
                error: err instanceof Error ? err.message : 'Failed to execute MCP command.',
              };
            }
          }
          const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
          appendAudit({
            tool: command.tool,
            summary: result.text || (result.ok ? 'Executed' : result.error || 'Failed'),
            status: result.ok ? 'ok' : 'error',
            durationMs,
          });
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'mcp:result', ...result }));
          }
        }
      };

      ws.onclose = (ev) => {
        if (wsRef.current === ws) {
          wsRef.current = null;
          setBridgeConnected(false);
          // Reconnect automatically only while enabled and not explicitly revoked/unauthorized
          if (
            configRef.current.enabled &&
            sessionIdRef.current === sid &&
            tokenRef.current === tok &&
            ev.code !== 1000 &&
            ev.code !== 4001 &&
            ev.code !== 4002 &&
            ev.code !== 4003
          ) {
            reconnectTimerRef.current = window.setTimeout(() => {
              connectWs(sid, tok);
            }, 2200);
          }
        }
      };

      ws.onerror = () => {
        setLastError('MCP live bridge connection interrupted.');
      };
    },
    [appendAudit, disconnectWs],
  );

  // Clean up WS on unmount (never leave orphan bridge)
  useEffect(() => {
    return () => {
      disconnectWs();
    };
  }, [disconnectWs]);

  const registerSessionOnServer = useCallback(
    async (nextConfig: McpUserConfig): Promise<{ sessionId: string; token: string } | null> => {
      const resp = await fetch('/api/mcp/session/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: nextConfig }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || 'Could not register private MCP session.');
      }
      const data = await resp.json();
      return { sessionId: String(data.sessionId), token: String(data.token) };
    },
    [],
  );

  const syncConfigToServer = useCallback(async (sid: string, tok: string, nextConfig: McpUserConfig) => {
    const resp = await fetch('/api/mcp/session/update', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tok}`,
      },
      body: JSON.stringify({ sessionId: sid, config: nextConfig }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || 'Could not update MCP server configuration.');
    }
  }, []);

  const setMcpEnabled = useCallback(
    async (enabled: boolean) => {
      setBusy(true);
      setLastError(null);
      try {
        const nextConfig: McpUserConfig = {
          ...configRef.current,
          enabled,
          ownerOnlyIsolation: true,
        };
        setConfig(nextConfig);
        saveSafeMcpPrefs(nextConfig);

        if (enabled) {
          if (sessionIdRef.current && tokenRef.current) {
            await syncConfigToServer(sessionIdRef.current, tokenRef.current, nextConfig);
            connectWs(sessionIdRef.current, tokenRef.current);
          } else {
            const created = await registerSessionOnServer(nextConfig);
            if (created) {
              setSessionId(created.sessionId);
              setBearerToken(created.token);
              sessionIdRef.current = created.sessionId;
              tokenRef.current = created.token;
              connectWs(created.sessionId, created.token);
            }
          }
        } else {
          disconnectWs();
          setVirtualCursor((prev) => ({ ...prev, visible: false, pressed: false }));
          if (sessionIdRef.current && tokenRef.current) {
            await syncConfigToServer(sessionIdRef.current, tokenRef.current, nextConfig).catch(() => {});
          }
        }
      } catch (err) {
        setLastError(err instanceof Error ? err.message : 'Failed to toggle MCP server.');
      } finally {
        setBusy(false);
      }
    },
    [connectWs, disconnectWs, registerSessionOnServer, syncConfigToServer],
  );

  const updateConfig = useCallback(
    async (patch: Partial<McpUserConfig>) => {
      const nextConfig: McpUserConfig = {
        ...configRef.current,
        ...patch,
        ownerOnlyIsolation: true,
      };
      setConfig(nextConfig);
      saveSafeMcpPrefs(nextConfig);
      if (patch.showVirtualCursorOverlay === false) {
        setVirtualCursor((prev) => ({ ...prev, visible: false }));
      }
      if (sessionIdRef.current && tokenRef.current) {
        try {
          await syncConfigToServer(sessionIdRef.current, tokenRef.current, nextConfig);
        } catch (err) {
          setLastError(err instanceof Error ? err.message : 'Failed to update MCP settings.');
        }
      }
    },
    [syncConfigToServer],
  );

  const rotateToken = useCallback(async () => {
    if (!sessionIdRef.current || !tokenRef.current) return;
    setBusy(true);
    setLastError(null);
    try {
      const resp = await fetch('/api/mcp/session/rotate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({ sessionId: sessionIdRef.current }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || 'Could not rotate MCP token.');
      }
      const data = await resp.json();
      const nextToken = String(data.token);
      setBearerToken(nextToken);
      tokenRef.current = nextToken;
      if (configRef.current.enabled) {
        connectWs(sessionIdRef.current, nextToken);
      }
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Could not rotate MCP token.');
    } finally {
      setBusy(false);
    }
  }, [connectWs]);

  const revokeSession = useCallback(async () => {
    setBusy(true);
    setLastError(null);
    try {
      disconnectWs();
      setVirtualCursor(INITIAL_VIRTUAL_CURSOR);
      const nextConfig: McpUserConfig = { ...configRef.current, enabled: false, ownerOnlyIsolation: true };
      setConfig(nextConfig);
      saveSafeMcpPrefs(nextConfig);
      if (sessionIdRef.current && tokenRef.current) {
        await fetch('/api/mcp/session/revoke', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: JSON.stringify({ sessionId: sessionIdRef.current }),
        }).catch(() => {});
      }
      setSessionId(null);
      setBearerToken(null);
      sessionIdRef.current = null;
      tokenRef.current = null;
    } finally {
      setBusy(false);
    }
  }, [disconnectWs]);

  const clearAuditLog = useCallback(() => setAuditLog([]), []);
  const hideVirtualCursor = useCallback(() => {
    setVirtualCursor((prev) => ({ ...prev, visible: false, pressed: false }));
  }, []);

  const endpointUrl =
    sessionId && typeof window !== 'undefined'
      ? `${window.location.origin}/api/mcp/${sessionId}`
      : null;

  return {
    config,
    sessionId,
    bearerToken,
    endpointUrl,
    bridgeConnected,
    busy,
    lastError,
    virtualCursor,
    auditLog,
    setMcpEnabled,
    updateConfig,
    rotateToken,
    revokeSession,
    clearAuditLog,
    hideVirtualCursor,
  };
}
