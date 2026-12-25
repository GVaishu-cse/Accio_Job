import { randomUUID } from "node:crypto";
import { type ConversationRole, Prisma, type PrismaClient } from "@twiggy-genie/database";
import type {
  ConversationEntity,
  ConversationMessageEntity,
  StructuredConversationContext,
} from "../types/conversation.types.js";

export interface ConversationRepository {
  createConversation(params: {
    userId: string;
    title: string;
  }): Promise<ConversationEntity>;
  findConversationByIdForUser(
    id: string,
    userId: string,
  ): Promise<ConversationEntity | null>;
  listConversationsByUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: ConversationEntity[]; total: number }>;
  deleteConversationForUser(id: string, userId: string): Promise<boolean>;
  updateContextState(
    conversationId: string,
    userId: string,
    contextState: StructuredConversationContext,
  ): Promise<void>;
  appendMessage(params: {
    conversationId: string;
    role: ConversationRole;
    content: string;
    metadata?: Record<string, unknown> | null;
  }): Promise<ConversationMessageEntity>;
  listRecentMessages(
    conversationId: string,
    limit: number,
  ): Promise<ConversationMessageEntity[]>;
  listAllMessages(conversationId: string): Promise<ConversationMessageEntity[]>;
}

function mapConversation(row: {
  id: string;
  userId: string;
  title: string;
  contextState: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
}): ConversationEntity {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    contextState:
      typeof row.contextState === "object" &&
      row.contextState !== null &&
      !Array.isArray(row.contextState)
        ? (row.contextState as unknown as StructuredConversationContext)
        : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapMessage(row: {
  id: string;
  conversationId: string;
  role: ConversationRole;
  content: string;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
}): ConversationMessageEntity {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role,
    content: row.content,
    metadata:
      typeof row.metadata === "object" &&
      row.metadata !== null &&
      !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null,
    createdAt: row.createdAt,
  };
}

export class PrismaConversationRepository implements ConversationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createConversation(params: {
    userId: string;
    title: string;
  }): Promise<ConversationEntity> {
    const row = await this.prisma.conversation.create({
      data: {
        id: randomUUID(),
        userId: params.userId,
        title: params.title.slice(0, 255),
      },
    });
    return mapConversation(row);
  }

  async findConversationByIdForUser(
    id: string,
    userId: string,
  ): Promise<ConversationEntity | null> {
    const row = await this.prisma.conversation.findFirst({
      where: { id, userId },
    });
    return row ? mapConversation(row) : null;
  }

  async listConversationsByUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: ConversationEntity[]; total: number }> {
    const skip = (page - 1) * limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.conversation.findMany({
        where: { userId },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip,
        take: limit,
      }),
      this.prisma.conversation.count({ where: { userId } }),
    ]);
    return { items: rows.map(mapConversation), total };
  }

  async deleteConversationForUser(id: string, userId: string): Promise<boolean> {
    const res = await this.prisma.conversation.deleteMany({
      where: { id, userId },
    });
    return res.count > 0;
  }

  async updateContextState(
    conversationId: string,
    userId: string,
    contextState: StructuredConversationContext,
  ): Promise<void> {
    await this.prisma.conversation.updateMany({
      where: { id: conversationId, userId },
      data: {
        contextState: contextState as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async appendMessage(params: {
    conversationId: string;
    role: ConversationRole;
    content: string;
    metadata?: Record<string, unknown> | null;
  }): Promise<ConversationMessageEntity> {
    const row = await this.prisma.$transaction(async (tx) => {
      const msg = await tx.conversationMessage.create({
        data: {
          id: randomUUID(),
          conversationId: params.conversationId,
          role: params.role,
          content: params.content,
          metadata: params.metadata
            ? (params.metadata as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });
      await tx.conversation.update({
        where: { id: params.conversationId },
        data: { updatedAt: new Date() },
      });
      return msg;
    });
    return mapMessage(row);
  }

  async listRecentMessages(
    conversationId: string,
    limit: number,
  ): Promise<ConversationMessageEntity[]> {
    const rows = await this.prisma.conversationMessage.findMany({
      where: { conversationId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    });
    return rows.reverse().map(mapMessage);
  }

  async listAllMessages(
    conversationId: string,
  ): Promise<ConversationMessageEntity[]> {
    const rows = await this.prisma.conversationMessage.findMany({
      where: { conversationId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map(mapMessage);
  }
}
