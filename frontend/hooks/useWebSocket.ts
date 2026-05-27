"use client";

import { useEffect, useRef } from "react";

import { useAuthStore } from "@/store/authStore";

const WS_URL_ENV = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000";

function wsUrlFor(sessionId: string, token: string | null): string {
  const qs = token ? `?token=${encodeURIComponent(token)}` : "";
  if (WS_URL_ENV) return `${WS_URL_ENV}/ws/${sessionId}${qs}`;
  if (typeof window === "undefined") return `/ws/${sessionId}${qs}`;
  const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${window.location.host}/ws/${sessionId}${qs}`;
}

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
      const token = useAuthStore.getState().token;
      ws = new WebSocket(wsUrlFor(sessionId, token));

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
