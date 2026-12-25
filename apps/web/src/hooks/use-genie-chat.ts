"use client";

import { useCallback, useRef, useState } from "react";
import { ApiError } from "@/lib/api-client";
import { useChatStream } from "@/hooks/use-chat-stream";
import { useConversation } from "@/hooks/use-conversation";
import { useLiveCart } from "@/hooks/use-live-cart";
import type {
  ChatPhase,
  ChatStreamEvent,
  ChatTurnMessage,
  PersistedConversationMessage,
  ToolActivityItem,
} from "@/types/chat";
import type { OrderPreview } from "@/types/api";

function hydrateMessages(persisted: PersistedConversationMessage[]): ChatTurnMessage[] {
  const turns: ChatTurnMessage[] = [];
  let pendingTools: ToolActivityItem[] = [];

  for (const row of persisted) {
    if (row.role === "TOOL") {
      const meta = row.metadata ?? {};
      pendingTools.push({
        id: row.id,
        toolName: typeof meta.toolName === "string" ? meta.toolName : "tool",
        label: typeof meta.toolName === "string" ? meta.toolName : "Tool execution",
        status: meta.status === "error" ? "error" : "success",
        summary: row.content,
        ...(typeof meta.errorCode === "string" ? { errorCode: meta.errorCode } : {}),
      });
    } else if (row.role === "USER") {
      pendingTools = [];
      turns.push({
        id: row.id,
        role: "user",
        content: row.content,
        createdAt: row.createdAt,
        toolActivities: [],
      });
    } else {
      turns.push({
        id: row.id,
        role: "assistant",
        content: row.content,
        createdAt: row.createdAt,
        toolActivities: pendingTools,
      });
      pendingTools = [];
    }
  }
  return turns;
}

export function useGenieChat() {
  const { startStream, stopStream } = useChatStream();
  const {
    conversations,
    isLoadingList,
    listError,
    refreshConversations,
    loadConversationMessages,
    deleteConversation,
  } = useConversation();
  const { syncFromBackend } = useLiveCart();

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState<string>("New conversation");
  const [messages, setMessages] = useState<ChatTurnMessage[]>([]);
  const [phase, setPhase] = useState<ChatPhase>("IDLE");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);

  // Track whether the current turn already finalized to prevent duplicate completion updates.
  const completedTurnRef = useRef<Set<string>>(new Set());

  const startNewConversation = useCallback(() => {
    stopStream();
    setActiveConversationId(null);
    setActiveTitle("New conversation");
    setMessages([]);
    setPhase("IDLE");
    setErrorBanner(null);
  }, [stopStream]);

  const selectConversation = useCallback(
    async (id: string) => {
      stopStream();
      setIsLoadingConversation(true);
      setErrorBanner(null);
      try {
        const data = await loadConversationMessages(id);
        setActiveConversationId(data.conversation.id);
        setActiveTitle(data.conversation.title);
        setMessages(hydrateMessages(data.messages));
        setPhase("IDLE");
      } catch (err) {
        setErrorBanner(
          err instanceof ApiError ? err.message : "Could not load conversation.",
        );
        setPhase("ERROR");
      } finally {
        setIsLoadingConversation(false);
      }
    },
    [loadConversationMessages, stopStream],
  );

  const removeConversation = useCallback(
    async (id: string) => {
      await deleteConversation(id);
      if (activeConversationId === id) {
        startNewConversation();
      }
    },
    [activeConversationId, deleteConversation, startNewConversation],
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;
      if (phase === "SUBMITTING" || phase === "STREAMING" || phase === "TOOL_RUNNING") {
        return;
      }

      setErrorBanner(null);
      setPhase("SUBMITTING");

      const turnId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const userMsg: ChatTurnMessage = {
        id: `${turnId}-user`,
        role: "user",
        content: text,
        createdAt: new Date().toISOString(),
        toolActivities: [],
      };
      const assistantMsgId = `${turnId}-assistant`;
      const assistantPlaceholder: ChatTurnMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        createdAt: new Date().toISOString(),
        isStreaming: true,
        toolActivities: [],
      };

      setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);

      const patchAssistant = (updater: (msg: ChatTurnMessage) => ChatTurnMessage) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? updater(m) : m)),
        );
      };

      const nextPhaseRef: { current: ChatPhase } = { current: "COMPLETED" };
      let receivedDone = false;

      const handleEvent = (event: ChatStreamEvent) => {
        switch (event.type) {
          case "conversation":
            setActiveConversationId(event.conversationId);
            setActiveTitle(event.title);
            break;

          case "text_delta":
            setPhase("STREAMING");
            patchAssistant((m) => ({ ...m, content: m.content + event.text }));
            break;

          case "tool_call":
            setPhase("TOOL_RUNNING");
            patchAssistant((m) => {
              // Avoid duplicate consecutive identical running chips.
              const last = m.toolActivities[m.toolActivities.length - 1];
              if (last && last.toolName === event.toolName && last.status === "running") {
                return m;
              }
              return {
                ...m,
                toolActivities: [
                  ...m.toolActivities,
                  {
                    id: `${turnId}-tool-${m.toolActivities.length}`,
                    toolName: event.toolName,
                    label: event.label,
                    status: "running",
                  },
                ],
              };
            });
            break;

          case "tool_result":
            patchAssistant((m) => {
              const updated = [...m.toolActivities];
              const idx = updated.findLastIndex(
                (t) => t.toolName === event.toolName && t.status === "running",
              );
              if (idx !== -1 && updated[idx]) {
                updated[idx] = {
                  ...updated[idx],
                  status: event.status,
                  summary: event.summary,
                  errorCode: event.errorCode,
                };
              } else {
                updated.push({
                  id: `${turnId}-tool-${updated.length}`,
                  toolName: event.toolName,
                  label: event.toolName,
                  status: event.status,
                  summary: event.summary,
                  errorCode: event.errorCode,
                });
              }
              return { ...m, toolActivities: updated };
            });
            setPhase("STREAMING");
            break;

          case "restaurant_results":
            patchAssistant((m) => ({ ...m, restaurants: event.restaurants }));
            break;

          case "dish_results":
            patchAssistant((m) => ({
              ...m,
              dishResults: { restaurant: event.restaurant, dishes: event.dishes },
            }));
            break;

          case "cart_updated":
            patchAssistant((m) => ({ ...m, cartSnapshot: event.cart }));
            void syncFromBackend();
            break;

          case "order_preview": {
            const preview = event.preview as OrderPreview;
            patchAssistant((m) => ({ ...m, orderPreview: preview }));
            nextPhaseRef.current = preview.requiresHighValueApproval
              ? "AWAITING_HIGH_VALUE_APPROVAL"
              : "AWAITING_ORDER_CONFIRMATION";
            break;
          }

          case "order_placed":
            patchAssistant((m) => ({ ...m, orderPlaced: event.order }));
            void syncFromBackend();
            break;

          case "order_tracking":
            patchAssistant((m) => ({ ...m, orderTracking: event.tracking }));
            break;

          case "error":
            patchAssistant((m) => ({
              ...m,
              error: { code: event.code, message: event.message },
            }));
            nextPhaseRef.current = "ERROR";
            break;

          case "done":
            if (completedTurnRef.current.has(event.messageId)) break;
            completedTurnRef.current.add(event.messageId);
            receivedDone = true;
            setActiveConversationId(event.conversationId);
            patchAssistant((m) => ({ ...m, isStreaming: false }));
            setPhase(nextPhaseRef.current);
            void refreshConversations();
            break;
        }
      };

      try {
        const result = await startStream({
          conversationId: activeConversationId ?? undefined,
          message: text,
          onEvent: handleEvent,
        });
        patchAssistant((m) => ({ ...m, isStreaming: false }));
        if (result.aborted) {
          setPhase("IDLE");
        } else if (!receivedDone) {
          setPhase(nextPhaseRef.current);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          patchAssistant((m) => ({ ...m, isStreaming: false }));
          setPhase("IDLE");
          return;
        }
        const message =
          err instanceof ApiError
            ? err.message
            : "Stream interrupted. Check your connection or recent orders before retrying.";
        patchAssistant((m) => ({
          ...m,
          isStreaming: false,
          error: { code: err instanceof ApiError ? err.code : "STREAM_ERROR", message },
        }));
        setPhase("ERROR");
        setErrorBanner(message);
      }
    },
    [
      activeConversationId,
      phase,
      refreshConversations,
      startStream,
      syncFromBackend,
    ],
  );

  const attachOrderPlacedResult = useCallback(
    (messageId: string, order: ChatTurnMessage["orderPlaced"]) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, orderPlaced: order } : m)),
      );
      setPhase("COMPLETED");
    },
    [],
  );

  const isBusy =
    phase === "SUBMITTING" || phase === "STREAMING" || phase === "TOOL_RUNNING";

  return {
    conversations,
    isLoadingList,
    listError,
    activeConversationId,
    activeTitle,
    messages,
    phase,
    isBusy,
    isLoadingConversation,
    errorBanner,
    setErrorBanner,
    sendMessage,
    stopStream,
    startNewConversation,
    selectConversation,
    removeConversation,
    refreshConversations,
    attachOrderPlacedResult,
  };
}
