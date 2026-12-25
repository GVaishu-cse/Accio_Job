"use client";

import React, { useEffect, useRef } from "react";
import { Sparkles } from "lucide-react";
import type { ChatOrderPlacedSummary, ChatTurnMessage } from "@/types/chat";
import { ChatMessageItem } from "./chat-message";
import { SUGGESTED_PROMPTS } from "./message-composer";

export function ChatMessageList({
  messages,
  onSendPrompt,
  onOrderPlaced,
  onRequestFreshPreview,
}: {
  messages: ChatTurnMessage[];
  onSendPrompt: (text: string) => void;
  onOrderPlaced: (messageId: string, order: ChatOrderPlacedSummary) => void;
  onRequestFreshPreview: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 120;
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-10 text-center sm:px-8">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-border-strong bg-primary-soft text-primary">
          <Sparkles className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-5 font-display text-2xl font-medium text-foreground sm:text-3xl">
          What are you craving today?
        </h2>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
          Genie connects live to Gemini and the Twiggy Genie MCP server to search real
          restaurants, browse menus, manage your cart, preview totals, and place confirmed
          orders.
        </p>

        <div className="mt-7 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSendPrompt(prompt)}
              className="rounded-lg border border-border-strong bg-background px-4 py-3 text-left text-xs leading-relaxed text-foreground transition hover:border-primary hover:bg-primary-soft/45"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      role="log"
      aria-live="polite"
      aria-label="Conversation messages"
      className="flex-1 overflow-y-auto px-4 py-5 sm:px-6"
    >
      <div className="mx-auto max-w-3xl space-y-5">
        {messages.map((msg) => (
          <ChatMessageItem
            key={msg.id}
            message={msg}
            onOrderPlaced={onOrderPlaced}
            onRequestFreshPreview={onRequestFreshPreview}
          />
        ))}
      </div>
    </div>
  );
}
