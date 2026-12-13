import { useEffect, useRef, useState, useCallback } from 'react';
import type { CollabChatMessage, CollaboratorPresence } from '../types/editor';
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
}

export function useCollaboration({
  roomId,
  userName,
  userColor,
  enabled,
  onRemoteEvent,
}: UseCollaborationOptions) {
  const [connected, setConnected] = useState(false);
  const [clientId, setClientId] = useState<string>(() => `cl_${Math.random().toString(36).slice(2, 10)}`);
  const [peers, setPeers] = useState<CollaboratorPresence[]>([]);
  const [chatMessages, setChatMessages] = useState<CollabChatMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const onRemoteEventRef = useRef(onRemoteEvent);
  const lastCursorSentRef = useRef(0);
  const seenEventsRef = useRef<Set<string>>(new Set());

  onRemoteEventRef.current = onRemoteEvent;

  useEffect(() => {
    if (!enabled) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnected(false);
      setPeers([]);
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
            roomId,
            clientId,
            name: userName,
            color: userColor,
          }),
        );
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'room:joined') {
            setClientId(msg.clientId);
            setPeers(Array.isArray(msg.presence) ? msg.presence : []);
            setChatMessages(Array.isArray(msg.chat) ? msg.chat : []);
          } else if (msg.type === 'user:joined' || msg.type === 'user:left') {
            setPeers(Array.isArray(msg.presence) ? msg.presence : []);
          } else if (msg.type === 'cursor:moved') {
            setPeers((prev) =>
              prev.map((p) =>
                p.clientId === msg.clientId
                  ? { ...p, cursor: { x: msg.x, y: msg.y }, tool: msg.tool, activeLayerId: msg.activeLayerId }
                  : p,
              ),
            );
          } else if (msg.type === 'canvas:event') {
            if (msg.eventId && seenEventsRef.current.has(msg.eventId)) return;
            if (msg.eventId) seenEventsRef.current.add(msg.eventId);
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
          reconnectTimerRef.current = window.setTimeout(connect, 2500);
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
  }, [enabled, roomId, userName, userColor, clientId]);

  const sendCursor = useCallback((x: number, y: number, tool: string, activeLayerId: string | null) => {
    const now = performance.now();
    if (now - lastCursorSentRef.current < 45) return; // Throttle to ~22fps
    lastCursorSentRef.current = now;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'cursor:move', x, y, tool, activeLayerId }));
    }
  }, []);

  const broadcastEvent = useCallback((action: string, payload: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      const eventId = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      seenEventsRef.current.add(eventId);
      wsRef.current.send(JSON.stringify({ type: 'canvas:event', eventId, action, payload }));
    }
  }, []);

  const sendChat = useCallback((text: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && text.trim()) {
      wsRef.current.send(JSON.stringify({ type: 'chat:send', text: text.trim() }));
    }
  }, []);

  const remotePeers = peers.filter((p) => p.clientId !== clientId);

  return {
    connected,
    clientId,
    peers,
    remotePeers,
    chatMessages,
    sendCursor,
    broadcastEvent,
    sendChat,
  };
}
