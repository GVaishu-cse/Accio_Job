"use client";

import { useCallback, useRef } from "react";
import { api } from "@/lib/api-client";
import { consumeSseStream } from "@/lib/chat-stream";
import type { ChatStreamEvent } from "@/types/chat";

export function useChatStream() {
  const abortRef = useRef<AbortController | null>(null);

  const startStream = useCallback(
    async (params: {
      conversationId?: string;
      message: string;
      onEvent: (event: ChatStreamEvent) => void;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await api.chat.openStream({
          conversationId: params.conversationId,
          message: params.message,
          signal: controller.signal,
        });
        if (!res.body) {
          throw new Error("Streaming response body was empty.");
        }
        await consumeSseStream(res.body, params.onEvent, controller.signal);
        return { aborted: controller.signal.aborted };
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [],
  );

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  return { startStream, stopStream };
}
