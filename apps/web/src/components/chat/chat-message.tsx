"use client";

import React from "react";
import { AlertCircle, Sparkles, User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChatOrderPlacedSummary, ChatTurnMessage } from "@/types/chat";
import { CartSummaryCard } from "./cart-summary-card";
import { ChatDishResultGrid } from "./dish-result-card";
import { OrderConfirmationCard, OrderTrackingCard } from "./order-confirmation-card";
import { OrderPreviewCard } from "./order-preview-card";
import { ChatRestaurantResultGrid } from "./restaurant-result-card";
import { SafeMarkdown } from "./safe-markdown";
import { ToolActivityList } from "./tool-activity";

export function ChatMessageItem({
  message,
  onOrderPlaced,
  onRequestFreshPreview,
}: {
  message: ChatTurnMessage;
  onOrderPlaced: (messageId: string, order: ChatOrderPlacedSummary) => void;
  onRequestFreshPreview: () => void;
}) {
  const isUser = message.role === "user";

  return (
    <div
      className={cn(
        "flex gap-3",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      {!isUser ? (
        <div
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-strong bg-primary-soft text-primary"
          aria-hidden="true"
        >
          <Sparkles className="h-4 w-4" />
        </div>
      ) : null}

      <div
        className={cn(
          "min-w-0 max-w-[92%] sm:max-w-[82%]",
          isUser && "flex flex-col items-end",
        )}
      >
        {isUser ? (
          <div className="rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground whitespace-pre-wrap break-words shadow-[var(--tg-shadow-xs)]">
            {message.content}
          </div>
        ) : (
          <div className="w-full rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-3 shadow-[var(--tg-shadow-xs)]">
            <ToolActivityList items={message.toolActivities} />

            {message.content ? (
              <SafeMarkdown content={message.content} />
            ) : message.isStreaming && message.toolActivities.length === 0 ? (
              <div
                aria-label="Genie is thinking"
                className="flex items-center gap-1.5 py-1 text-xs text-muted-foreground"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
                <span className="ml-1">Genie is responding…</span>
              </div>
            ) : null}

            {message.isStreaming && message.content ? (
              <span
                aria-hidden="true"
                className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-accent align-middle"
              />
            ) : null}

            {message.error ? (
              <div
                role="alert"
                className="mt-2.5 flex items-start gap-2 rounded-md border border-error/30 bg-error-soft px-3 py-2 text-xs text-error"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{message.error.message}</span>
              </div>
            ) : null}

            {message.restaurants && message.restaurants.length > 0 ? (
              <ChatRestaurantResultGrid restaurants={message.restaurants} />
            ) : null}

            {message.dishResults && message.dishResults.dishes.length > 0 ? (
              <ChatDishResultGrid
                restaurant={message.dishResults.restaurant}
                dishes={message.dishResults.dishes}
              />
            ) : null}

            {message.cartSnapshot ? (
              <CartSummaryCard cart={message.cartSnapshot} />
            ) : null}

            {message.orderPreview ? (
              <OrderPreviewCard
                preview={message.orderPreview}
                alreadyPlaced={Boolean(message.orderPlaced)}
                onOrderPlaced={(order) => onOrderPlaced(message.id, order)}
                onRequestFreshPreview={onRequestFreshPreview}
              />
            ) : null}

            {message.orderPlaced ? (
              <OrderConfirmationCard order={message.orderPlaced} />
            ) : null}

            {message.orderTracking ? (
              <OrderTrackingCard tracking={message.orderTracking} />
            ) : null}
          </div>
        )}
      </div>

      {isUser ? (
        <div
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground"
          aria-hidden="true"
        >
          <User className="h-4 w-4" />
        </div>
      ) : null}
    </div>
  );
}
