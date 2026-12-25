import { z } from "zod";
import type { ChatStreamEvent } from "@/types/chat";

const baseEventSchema = z.object({
  type: z.enum([
    "conversation",
    "text_delta",
    "tool_call",
    "tool_result",
    "restaurant_results",
    "dish_results",
    "cart_updated",
    "order_preview",
    "order_placed",
    "order_tracking",
    "done",
    "error",
  ]),
});

/**
 * Validates and parses a single SSE `data:` JSON payload into a typed event.
 * Rejects malformed payloads or forged unknown event types safely.
 */
export function parseSseEventPayload(rawData: string): ChatStreamEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }

  const base = baseEventSchema.safeParse(parsed);
  if (!base.success || typeof parsed !== "object" || parsed === null) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  switch (base.data.type) {
    case "conversation":
      if (typeof obj.conversationId === "string" && typeof obj.title === "string") {
        return { type: "conversation", conversationId: obj.conversationId, title: obj.title };
      }
      return null;
    case "text_delta":
      return typeof obj.text === "string" ? { type: "text_delta", text: obj.text } : null;
    case "tool_call":
      if (typeof obj.toolName === "string" && typeof obj.label === "string") {
        return {
          type: "tool_call",
          toolName: obj.toolName,
          status: "running",
          label: obj.label,
        };
      }
      return null;
    case "tool_result":
      if (
        typeof obj.toolName === "string" &&
        (obj.status === "success" || obj.status === "error") &&
        typeof obj.summary === "string"
      ) {
        return {
          type: "tool_result",
          toolName: obj.toolName,
          status: obj.status,
          summary: obj.summary,
          ...(typeof obj.errorCode === "string" ? { errorCode: obj.errorCode } : {}),
        };
      }
      return null;
    case "restaurant_results":
      return Array.isArray(obj.restaurants)
        ? {
            type: "restaurant_results",
            restaurants: obj.restaurants as ChatStreamEvent extends {
              type: "restaurant_results";
              restaurants: infer R;
            }
              ? R
              : never,
          }
        : null;
    case "dish_results":
      return Array.isArray(obj.dishes)
        ? {
            type: "dish_results",
            restaurant:
              typeof obj.restaurant === "object" && obj.restaurant !== null
                ? (obj.restaurant as never)
                : null,
            dishes: obj.dishes as never,
          }
        : null;
    case "cart_updated":
      return typeof obj.cart === "object" && obj.cart !== null
        ? { type: "cart_updated", cart: obj.cart as never }
        : null;
    case "order_preview":
      if (
        typeof obj.preview === "object" &&
        obj.preview !== null &&
        typeof (obj.preview as Record<string, unknown>).confirmationId === "string"
      ) {
        return { type: "order_preview", preview: obj.preview as never };
      }
      return null;
    case "order_placed":
      if (
        typeof obj.order === "object" &&
        obj.order !== null &&
        typeof (obj.order as Record<string, unknown>).orderNumber === "string"
      ) {
        return { type: "order_placed", order: obj.order as never };
      }
      return null;
    case "order_tracking":
      return typeof obj.tracking === "object" && obj.tracking !== null
        ? { type: "order_tracking", tracking: obj.tracking as never }
        : null;
    case "done":
      if (typeof obj.conversationId === "string" && typeof obj.messageId === "string") {
        return {
          type: "done",
          conversationId: obj.conversationId,
          messageId: obj.messageId,
          usage: obj.usage as never,
        };
      }
      return null;
    case "error":
      return {
        type: "error",
        code: typeof obj.code === "string" ? obj.code : "AGENT_ERROR",
        message:
          typeof obj.message === "string"
            ? obj.message
            : "Unable to complete the request.",
      };
    default:
      return null;
  }
}

/**
 * Incrementally parses an SSE `ReadableStream<Uint8Array>` chunk-by-chunk,
 * invoking `onEvent` in exact server order without buffering the full response.
 */
export async function consumeSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      if (signal?.aborted) break;
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      let separatorIndex = buffer.indexOf("\n\n");
      while (separatorIndex !== -1) {
        const block = buffer.slice(0, separatorIndex);
        buffer = buffer.slice(separatorIndex + 2);
        const dataLines = block
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim());
        if (dataLines.length > 0) {
          const event = parseSseEventPayload(dataLines.join("\n"));
          if (event) onEvent(event);
        }
        separatorIndex = buffer.indexOf("\n\n");
      }
    }

    // Flush any final block missing trailing blank line.
    const trailing = buffer.trim();
    if (trailing && !signal?.aborted) {
      const dataLines = trailing
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim());
      if (dataLines.length > 0) {
        const event = parseSseEventPayload(dataLines.join("\n"));
        if (event) onEvent(event);
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancel errors on already-closed streams.
    }
    reader.releaseLock();
  }
}
