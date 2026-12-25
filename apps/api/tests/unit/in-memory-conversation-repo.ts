import { randomUUID } from "node:crypto";
import type { ConversationRole } from "@twiggy-genie/database";
import type { ConversationRepository } from "../../src/modules/agent/conversation/conversation.repository.js";
import type {
  RecordUsageInput,
  TokenUsageRepository,
} from "../../src/modules/agent/llm/token-usage.service.js";
import type {
  ConversationEntity,
  ConversationMessageEntity,
  StructuredConversationContext,
} from "../../src/modules/agent/types/conversation.types.js";

export class InMemoryConversationRepository implements ConversationRepository {
  public readonly conversations = new Map<string, ConversationEntity>();
  public readonly messages: ConversationMessageEntity[] = [];

  async createConversation(params: {
    userId: string;
    title: string;
  }): Promise<ConversationEntity> {
    const now = new Date();
    const conv: ConversationEntity = {
      id: randomUUID(),
      userId: params.userId,
      title: params.title,
      contextState: null,
      createdAt: now,
      updatedAt: now,
    };
    this.conversations.set(conv.id, conv);
    return structuredClone(conv);
  }

  async findConversationByIdForUser(
    id: string,
    userId: string,
  ): Promise<ConversationEntity | null> {
    const c = this.conversations.get(id);
    return c && c.userId === userId ? structuredClone(c) : null;
  }

  async listConversationsByUser(userId: string, page: number, limit: number) {
    const items = [...this.conversations.values()]
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    const start = (page - 1) * limit;
    return {
      items: items.slice(start, start + limit).map((c) => structuredClone(c)),
      total: items.length,
    };
  }

  async deleteConversationForUser(id: string, userId: string): Promise<boolean> {
    const c = this.conversations.get(id);
    if (!c || c.userId !== userId) return false;
    this.conversations.delete(id);
    for (let i = this.messages.length - 1; i >= 0; i -= 1) {
      if (this.messages[i]?.conversationId === id) {
        this.messages.splice(i, 1);
      }
    }
    return true;
  }

  async updateContextState(
    conversationId: string,
    userId: string,
    contextState: StructuredConversationContext,
  ): Promise<void> {
    const c = this.conversations.get(conversationId);
    if (c && c.userId === userId) {
      c.contextState = structuredClone(contextState);
      c.updatedAt = new Date();
    }
  }

  async appendMessage(params: {
    conversationId: string;
    role: ConversationRole;
    content: string;
    metadata?: Record<string, unknown> | null;
  }): Promise<ConversationMessageEntity> {
    const msg: ConversationMessageEntity = {
      id: randomUUID(),
      conversationId: params.conversationId,
      role: params.role,
      content: params.content,
      metadata: params.metadata ? structuredClone(params.metadata) : null,
      createdAt: new Date(),
    };
    this.messages.push(msg);
    const conv = this.conversations.get(params.conversationId);
    if (conv) conv.updatedAt = new Date();
    return structuredClone(msg);
  }

  async listRecentMessages(conversationId: string, limit: number) {
    return this.messages
      .filter((m) => m.conversationId === conversationId)
      .slice(-limit)
      .map((m) => structuredClone(m));
  }

  async listAllMessages(conversationId: string) {
    return this.messages
      .filter((m) => m.conversationId === conversationId)
      .map((m) => structuredClone(m));
  }
}

export class InMemoryTokenUsageRepository implements TokenUsageRepository {
  public readonly records: Array<
    RecordUsageInput & { estimatedCostUsd: number | null }
  > = [];

  async record(
    input: RecordUsageInput & { estimatedCostUsd: number | null },
  ): Promise<void> {
    this.records.push(structuredClone(input));
  }
}
