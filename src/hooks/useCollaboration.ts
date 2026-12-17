import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import type { CollabChatMessage, CollaboratorPresence, SerializedProject } from '../types/editor';
import { logClient } from '../utils/logger';

export interface RemoteCanvasEvent {
  eventId: string;
  action: string;
  senderId: string;
  senderName: string;
  payload: any;
}

interface UseCollaborationOptions {
  roomId: string;
  userName: string;
  userColor: string;
  enabled: boolean;
  onRemoteEvent: (event: RemoteCanvasEvent) => void;
  onStateSync?: (snapshot: SerializedProject, options?: { forceReplace?: boolean }) => void;
  onStateRequest?: (targetClientId: string) => void;
}

function getOrCreateStableClientId(): string {
  try {
    const existing = window.sessionStorage.getItem('shoal_collab_client_id');
    if (existing && /^cl_[a-z0-9]{4,16}$/i.test(existing)) return existing;
    const created = `cl_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem('shoal_collab_client_id', created);
    return created;
  } catch {
    return `cl_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function useCollaboration({
  roomId,
  userName,
  userColor,
  enabled,
  onRemoteEvent,
  onStateSync,
  onStateRequest,
}: UseCollaborationOptions) {
  const [connected, setConnected] = useState(false);
  const [clientId, setClientId] = useState<string>(() => getOrCreateStableClientId());
  const [assignedColor, setAssignedColor] = useState<string>(userColor);
  const [peers, setPeers] = useState<CollaboratorPresence[]>([]);
  const [chatMessages, setChatMessages] = useState<CollabChatMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const clientIdRef = useRef(clientId);
  clientIdRef.current = clientId;

  const onRemoteEventRef = useRef(onRemoteEvent);
  const onStateSyncRef = useRef(onStateSync);
  const onStateRequestRef = useRef(onStateRequest);
  const lastCursorSentRef = useRef(0);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const pendingOutboundRef = useRef<string[]>([]);

  onRemoteEventRef.current = onRemoteEvent;
  onStateSyncRef.current = onStateSync;
  onStateRequestRef.current = onStateRequest;

  const rememberEventId = useCallback((eventId: string) => {
    const set = seenEventsRef.current;
    set.add(eventId);
    if (set.size > 2000) {
      const oldest = set.values().next().value;
      if (oldest) set.delete(oldest);
    }
  }, []);

  useEffect(() => {
    setAssignedColor(userColor);
  }, [userColor]);

  useEffect(() => {
    if (!enabled) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnected(false);
      setPeers([]);
      setChatMessages([]);
      return;
    }

    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId: roomId.trim().toUpperCase(),
            clientId: clientIdRef.current,
            name: userName,
            color: userColor,
          }),
        );
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'room:joined') {
            if (typeof msg.clientId === 'string' && msg.clientId) {
              clientIdRef.current = msg.clientId;
              setClientId(msg.clientId);
              try {
                window.sessionStorage.setItem('shoal_collab_client_id', msg.clientId);
              } catch {
                // ignore storage quota errors
              }
            }
            if (typeof msg.assignedColor === 'string' && msg.assignedColor) {
              setAssignedColor(msg.assignedColor);
            }
            setPeers(Array.isArray(msg.presence) ? msg.presence : []);
            setChatMessages(Array.isArray(msg.chat) ? msg.chat : []);

            // Apply latest server room snapshot if provided
            if (msg.snapshot && typeof msg.snapshot === 'object') {
              onStateSyncRef.current?.(msg.snapshot as SerializedProject, { forceReplace: false });
            }
            // Replay recent events that occurred after snapshot
            if (Array.isArray(msg.recentEvents) && msg.recentEvents.length > 0) {
              for (const ev of msg.recentEvents) {
                if (!ev || typeof ev !== 'object' || typeof ev.action !== 'string') continue;
                if (ev.senderId === clientIdRef.current) continue;
                if (ev.eventId && seenEventsRef.current.has(ev.eventId)) continue;
                if (ev.eventId) rememberEventId(ev.eventId);
                onRemoteEventRef.current({
                  eventId: ev.eventId || `replay_${Math.random().toString(36).slice(2, 8)}`,
                  action: ev.action,
                  senderId: ev.senderId || 'peer',
                  senderName: ev.senderName || 'Collaborator',
                  payload: ev.payload,
                });
              }
            }
            // Flush any reliable local edits queued during brief reconnection
            if (pendingOutboundRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
              const queued = pendingOutboundRef.current.splice(0, pendingOutboundRef.current.length);
              for (const rawMsg of queued) {
                ws.send(rawMsg);
              }
            }
          } else if (msg.type === 'state:request' && typeof msg.targetClientId === 'string') {
            onStateRequestRef.current?.(msg.targetClientId);
          } else if (msg.type === 'state:sync' && msg.snapshot && typeof msg.snapshot === 'object') {
            onStateSyncRef.current?.(msg.snapshot as SerializedProject, {
              forceReplace: Boolean(msg.forceReplace),
            });
          } else if (msg.type === 'user:joined' || msg.type === 'user:left') {
            setPeers(Array.isArray(msg.presence) ? msg.presence : []);
          } else if (msg.type === 'cursor:moved') {
            setPeers((prev) =>
              prev.map((p) =>
                p.clientId === msg.clientId
                  ? {
                      ...p,
                      cursor: { x: Number(msg.x) || 0, y: Number(msg.y) || 0 },
                      tool: typeof msg.tool === 'string' ? msg.tool : p.tool,
                      activeLayerId: msg.activeLayerId ?? p.activeLayerId,
                      isDrawing: Boolean(msg.isDrawing),
                      brushSize: typeof msg.brushSize === 'number' ? msg.brushSize : p.brushSize,
                    }
                  : p,
              ),
            );
          } else if (msg.type === 'cursor:left') {
            setPeers((prev) =>
              prev.map((p) =>
                p.clientId === msg.clientId
                  ? { ...p, cursor: null, isDrawing: false }
                  : p,
              ),
            );
          } else if (msg.type === 'presence:updated') {
            setPeers((prev) =>
              prev.map((p) =>
                p.clientId === msg.clientId
                  ? {
                      ...p,
                      name: typeof msg.name === 'string' ? msg.name : p.name,
                      color: typeof msg.color === 'string' ? msg.color : p.color,
                      tool: typeof msg.tool === 'string' ? msg.tool : p.tool,
                      activeLayerId: msg.activeLayerId !== undefined ? msg.activeLayerId : p.activeLayerId,
                    }
                  : p,
              ),
            );
          } else if (msg.type === 'canvas:event') {
            if (msg.senderId === clientIdRef.current) return;
            if (msg.action !== 'stroke:stream' && msg.eventId && seenEventsRef.current.has(msg.eventId)) return;
            if (msg.eventId && msg.action !== 'stroke:stream') rememberEventId(msg.eventId);
            onRemoteEventRef.current(msg as RemoteCanvasEvent);
          } else if (msg.type === 'chat:message' && msg.message) {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.message.id)) return prev;
              return [...prev.slice(-99), msg.message];
            });
          }
        } catch (err) {
          logClient('WARN', 'collab', `Malformed WS message: ${String(err)}`);
        }
      };

      ws.onclose = () => {
        setConnected(false);
        wsRef.current = null;
        if (!disposed) {
          reconnectTimerRef.current = window.setTimeout(connect, 2000);
        }
      };

      ws.onerror = () => {
        // Handled cleanly by onclose reconnect
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enabled, roomId, userName, userColor, rememberEventId]);

  const sendCursor = useCallback(
    (x: number, y: number, tool: string, activeLayerId: string | null, isDrawing = false, brushSize?: number) => {
      const now = performance.now();
      if (now - lastCursorSentRef.current < 28) return; // ~35fps smooth live tracking
      lastCursorSentRef.current = now;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'cursor:move',
            x,
            y,
            tool,
            activeLayerId,
            isDrawing,
            brushSize,
          }),
        );
      }
    },
    [],
  );

  const sendCursorLeave = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'cursor:leave' }));
    }
  }, []);

  const sendPresenceUpdate = useCallback(
    (patch: { tool?: string; activeLayerId?: string | null; name?: string; color?: string }) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'presence:update', ...patch }));
      }
    },
    [],
  );

  const sendStateSync = useCallback(
    (snapshot: SerializedProject, targetClientId?: string, forceReplace = false) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'state:sync',
            snapshot,
            targetClientId,
            forceReplace,
          }),
        );
      }
    },
    [],
  );

  const broadcastEvent = useCallback(
    (action: string, payload: unknown) => {
      const eventId = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      if (action !== 'stroke:stream') rememberEventId(eventId);
      const encoded = JSON.stringify({ type: 'canvas:event', eventId, action, payload });
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(encoded);
      } else if (action !== 'stroke:stream') {
        // Queue reliable mutations during transient drops so layers & commits are never lost
        pendingOutboundRef.current.push(encoded);
        if (pendingOutboundRef.current.length > 60) {
          pendingOutboundRef.current.shift();
        }
      }
    },
    [rememberEventId],
  );

  const sendChat = useCallback((text: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && text.trim()) {
      wsRef.current.send(JSON.stringify({ type: 'chat:send', text: text.trim() }));
    }
  }, []);

  const remotePeers = useMemo(() => peers.filter((p) => p.clientId !== clientId), [peers, clientId]);

  return useMemo(
    () => ({
      connected,
      clientId,
      assignedColor,
      peers,
      remotePeers,
      chatMessages,
      sendCursor,
      sendCursorLeave,
      sendPresenceUpdate,
      sendStateSync,
      broadcastEvent,
      sendChat,
    }),
    [
      connected,
      clientId,
      assignedColor,
      peers,
      remotePeers,
      chatMessages,
      sendCursor,
      sendCursorLeave,
      sendPresenceUpdate,
      sendStateSync,
      broadcastEvent,
      sendChat,
    ],
  );
}
