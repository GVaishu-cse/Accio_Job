import { describe, expect, it } from "vitest";
import { consumeSseStream, parseSseEventPayload } from "@/lib/chat-stream";
import type { ChatStreamEvent } from "@/types/chat";

function makeStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe("chat SSE stream parser", () => {
  it("parses split SSE chunks in exact order including text, tools, and done", async () => {
    const rawStream = makeStream([
      'event: conversation\ndata: {"type":"conversation","conversationId":"c1","title":"Dosa search"}\n\n',
      'event: tool_call\ndata: {"type":"tool_call","toolName":"search_restaurants","status":"running","label":"Searching..."}\n',
      '\nevent: text_delta\ndata: {"type":"text_delta","text":"Found "}\n\n',
      'event: text_delta\ndata: {"type":"text_delta","text":"Chaat Hub 1."}\n\n',
      'event: done\ndata: {"type":"done","conversationId":"c1","messageId":"m1","usage":{"modelName":"gemini-3.5-flash-lite","inputTokens":10,"outputTokens":5,"totalTokens":15,"durationMs":120,"toolCallCount":1,"estimatedCostUsd":null}}\n\n',
    ]);

    const events: ChatStreamEvent[] = [];
    await consumeSseStream(rawStream, (ev) => events.push(ev));

    expect(events.map((e) => e.type)).toEqual([
      "conversation",
      "tool_call",
      "text_delta",
      "text_delta",
      "done",
    ]);
    expect(events[2]).toEqual({ type: "text_delta", text: "Found " });
    expect(events[3]).toEqual({ type: "text_delta", text: "Chaat Hub 1." });
  });

  it("rejects malformed JSON, forged unknown events, and order_preview missing confirmationId", () => {
    expect(parseSseEventPayload("{not-json")).toBeNull();
    expect(parseSseEventPayload('{"type":"forged_admin_override"}')).toBeNull();
    expect(
      parseSseEventPayload('{"type":"order_preview","preview":{"restaurant":{}}}'),
    ).toBeNull();
    expect(
      parseSseEventPayload('{"type":"order_placed","order":{"status":"PLACED"}}'),
    ).toBeNull();
  });

  it("stops consuming when abort signal triggers", async () => {
    const controller = new AbortController();
    const events: ChatStreamEvent[] = [];
    const stream = makeStream([
      'data: {"type":"text_delta","text":"one"}\n\n',
      'data: {"type":"text_delta","text":"two"}\n\n',
    ]);
    await consumeSseStream(
      stream,
      (ev) => {
        events.push(ev);
        controller.abort();
      },
      controller.signal,
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({ type: "text_delta", text: "one" });
  });
});
