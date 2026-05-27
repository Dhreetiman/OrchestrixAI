"use client";

import { useEffect, useRef } from "react";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000";

type Options = {
  onMessage: (raw: string) => void;
  onOpen?: () => void;
  onClose?: () => void;
  maxRetries?: number;
};

/**
 * Connects to /ws/{sessionId}; reconnects with exponential backoff up to maxRetries.
 * Pass sessionId=null to disconnect.
 */
export function useWebSocket(sessionId: string | null, opts: Options) {
  const { onMessage, onOpen, onClose, maxRetries = 5 } = opts;
  const onMessageRef = useRef(onMessage);
  const onOpenRef = useRef(onOpen);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onMessageRef.current = onMessage;
    onOpenRef.current = onOpen;
    onCloseRef.current = onClose;
  }, [onMessage, onOpen, onClose]);

  useEffect(() => {
    if (!sessionId) return;

    let ws: WebSocket | null = null;
    let attempt = 0;
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (cancelled) return;
      ws = new WebSocket(`${WS_URL}/ws/${sessionId}`);

      ws.onopen = () => {
        attempt = 0;
        onOpenRef.current?.();
      };
      ws.onmessage = (ev) => onMessageRef.current(ev.data as string);
      ws.onclose = () => {
        onCloseRef.current?.();
        if (cancelled || attempt >= maxRetries) return;
        const delay = Math.min(1000 * 2 ** attempt, 10_000);
        attempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [sessionId, maxRetries]);
}
