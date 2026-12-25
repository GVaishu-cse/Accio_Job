import type { ConversationRole } from "@twiggy-genie/database";
import { NotFoundError } from "../../../shared/errors/app-error.js";
import {
  buildPaginationMeta,
  type PaginationMeta,
} from "../../../shared/utils/response.js";
import type { ConfirmationPolicyService } from "../policies/confirmation-policy.service.js";
import type {
  ConversationEntity,
  ConversationMessageEntity,
  StructuredConversationContext,
} from "../types/conversation.types.js";
import type { ConversationRepository } from "./conversation.repository.js";

function deriveConversationTitle(firstMessage: string): string {
  const cleaned = firstMessage.replace(/\s+/g, " ").trim();
  if (cleaned.length <= 60) return cleaned || "New conversation";
  return `${cleaned.slice(0, 57)}...`;
}

export class ConversationService {
  constructor(
    private readonly repository: ConversationRepository,
    private readonly confirmationPolicy: ConfirmationPolicyService,
  ) {}

  async getOrCreateConversation(params: {
    userId: string;
    conversationId?: string;
    firstMessage: string;
  }): Promise<ConversationEntity> {
    if (params.conversationId) {
      const existing = await this.repository.findConversationByIdForUser(
        params.conversationId,
        params.userId,
      );
      if (!existing) {
        throw new NotFoundError("Conversation not found");
      }
      return existing;
    }

    return this.repository.createConversation({
      userId: params.userId,
      title: deriveConversationTitle(params.firstMessage),
    });
  }

  async listConversations(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ conversations: ConversationEntity[]; meta: PaginationMeta }> {
    const { items, total } = await this.repository.listConversationsByUser(
      userId,
      page,
      limit,
    );
    return {
      conversations: items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getConversationWithMessages(
    id: string,
    userId: string,
  ): Promise<{
    conversation: ConversationEntity;
    messages: ConversationMessageEntity[];
  }> {
    const conversation = await this.repository.findConversationByIdForUser(
      id,
      userId,
    );
    if (!conversation) {
      throw new NotFoundError("Conversation not found");
    }
    const messages = await this.repository.listAllMessages(conversation.id);
    return { conversation, messages };
  }

  async deleteConversation(
    id: string,
    userId: string,
  ): Promise<{ success: true }> {
    const deleted = await this.repository.deleteConversationForUser(id, userId);
    if (!deleted) {
      throw new NotFoundError("Conversation not found");
    }
    return { success: true };
  }

  async saveMessage(params: {
    conversationId: string;
    role: ConversationRole;
    content: string;
    metadata?: Record<string, unknown> | null;
  }): Promise<ConversationMessageEntity> {
    const sanitizedMetadata = params.metadata
      ? (this.confirmationPolicy.sanitizeForPersistence(
          params.metadata,
        ) as Record<string, unknown>)
      : null;

    return this.repository.appendMessage({
      conversationId: params.conversationId,
      role: params.role,
      content: params.content,
      metadata: sanitizedMetadata,
    });
  }

  async getRecentMessages(
    conversationId: string,
    limit: number,
  ): Promise<ConversationMessageEntity[]> {
    return this.repository.listRecentMessages(conversationId, limit);
  }

  async updateContextState(
    conversationId: string,
    userId: string,
    contextState: StructuredConversationContext,
  ): Promise<void> {
    const sanitized = this.confirmationPolicy.sanitizeForPersistence(
      contextState,
    ) as StructuredConversationContext;
    await this.repository.updateContextState(conversationId, userId, sanitized);
  }
}
