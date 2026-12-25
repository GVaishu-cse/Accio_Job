"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import type { ConversationSummary, PersistedConversationMessage } from "@/types/chat";

export function useConversation() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const refreshConversations = useCallback(async () => {
    if (!isAuthenticated) {
      setConversations([]);
      setListError(null);
      return [];
    }
    setIsLoadingList(true);
    setListError(null);
    try {
      const res = await api.chat.listConversations({ page: 1, limit: 40 });
      setConversations(res.data);
      return res.data;
    } catch (err) {
      setListError(
        err instanceof ApiError ? err.message : "Unable to load conversations.",
      );
      return [];
    } finally {
      setIsLoadingList(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;
    void refreshConversations();
  }, [authLoading, refreshConversations]);

  const loadConversationMessages = useCallback(
    async (
      id: string,
    ): Promise<{ conversation: ConversationSummary; messages: PersistedConversationMessage[] }> => {
      return api.chat.getConversation(id);
    },
    [],
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      await api.chat.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
    },
    [],
  );

  return {
    conversations,
    isLoadingList,
    listError,
    refreshConversations,
    loadConversationMessages,
    deleteConversation,
  };
}
