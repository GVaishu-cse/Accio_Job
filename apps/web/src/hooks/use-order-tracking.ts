"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import type { OrderTracking } from "@/types/api";

export type TrackingConnectionState =
  | "connecting"
  | "live"
  | "reconnecting"
  | "error";

export function useOrderTracking(orderId: string) {
  const [tracking, setTracking] = useState<OrderTracking | null>(null);
  const [connectionState, setConnectionState] =
    useState<TrackingConnectionState>("connecting");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const retryCountRef = useRef(0);
  const terminalRef = useRef(false);

  const applyTracking = useCallback((next: OrderTracking) => {
    setTracking(next);
    setIsLoading(false);
    setError(null);
    if (next.status === "DELIVERED" || next.status === "CANCELLED") {
      terminalRef.current = true;
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await api.orders.track(orderId);
      applyTracking(data);
    } catch (err) {
      setIsLoading(false);
      setError(
        err instanceof ApiError ? err.message : "Could not load order tracking.",
      );
      setConnectionState("error");
    }
  }, [applyTracking, orderId]);

  useEffect(() => {
    terminalRef.current = false;
    retryCountRef.current = 0;

    let cancelled = false;
    let streamController: AbortController | null = null;
    let reconnectTimer: number | null = null;

    const scheduleReconnect = () => {
      if (cancelled || terminalRef.current) return;
      retryCountRef.current += 1;
      const delay = Math.min(15_000, 1500 * Math.pow(1.6, Math.min(retryCountRef.current, 6)));
      setConnectionState("reconnecting");
      reconnectTimer = window.setTimeout(() => {
        void connect();
      }, delay);
    };

    const connect = async () => {
      if (cancelled) return;
      streamController?.abort();
      const ctrl = new AbortController();
      streamController = ctrl;
      setConnectionState(retryCountRef.current === 0 ? "connecting" : "reconnecting");

      try {
        const res = await api.orders.openEventsStream(orderId, ctrl.signal);
        if (!res.body) {
          throw new Error("Missing SSE body");
        }
        setConnectionState("live");
        retryCountRef.current = 0;

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (!cancelled && !ctrl.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let sep = buffer.indexOf("\n\n");
          while (sep !== -1) {
            const block = buffer.slice(0, sep);
            buffer = buffer.slice(sep + 2);
            const dataLine = block
              .split(/\r?\n/)
              .find((l) => l.startsWith("data:"));
            if (dataLine) {
              try {
                const payload = JSON.parse(dataLine.slice(5).trim()) as {
                  type?: string;
                  tracking?: OrderTracking;
                };
                if (payload.tracking) {
                  applyTracking(payload.tracking);
                }
              } catch {
                // Ignore malformed keepalive or partial frames.
              }
            }
            sep = buffer.indexOf("\n\n");
          }
        }

        if (!cancelled && !terminalRef.current) {
          scheduleReconnect();
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        if (err instanceof ApiError && (err.status === 404 || err.status === 403 || err.status === 401)) {
          setIsLoading(false);
          setError(err.message);
          setConnectionState("error");
          return;
        }
        // Fallback authoritative fetch before retry.
        await refresh();
        scheduleReconnect();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && !cancelled) {
        void refresh();
        if (!terminalRef.current && connectionState !== "live") {
          void connect();
        }
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    void connect();

    return () => {
      cancelled = true;
      streamController?.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [applyTracking, orderId, refresh]);

  return {
    tracking,
    connectionState,
    isLoading,
    error,
    refresh,
  };
}
