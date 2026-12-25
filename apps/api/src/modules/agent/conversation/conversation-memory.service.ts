import type { ModelMessage } from "ai";
import { ConversationRole } from "@twiggy-genie/database";
import type { ConversationMessageEntity } from "../types/conversation.types.js";

/**
 * Converts persisted conversation messages into a bounded Vercel AI SDK
 * ModelMessage window. TOOL metadata is kept separated from USER/ASSISTANT text.
 */
export class ConversationMemoryService {
  buildModelMessages(
    messages: readonly ConversationMessageEntity[],
    maxMessages: number,
  ): ModelMessage[] {
    const windowSlice = messages.slice(-maxMessages);
    const modelMessages: ModelMessage[] = [];

    for (const msg of windowSlice) {
      if (msg.role === ConversationRole.USER) {
        modelMessages.push({
          role: "user",
          content: msg.content,
        });
      } else if (msg.role === ConversationRole.ASSISTANT) {
        modelMessages.push({
          role: "assistant",
          content: msg.content,
        });
      }
      // Persisted TOOL audit rows are deliberately NOT injected as raw untrusted
      // system instructions; fresh authoritative state comes from MCP tools.
    }

    return modelMessages;
  }
}
