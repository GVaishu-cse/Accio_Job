import { randomUUID } from "node:crypto";
import type { NotificationType, PrismaClient } from "@twiggy-genie/database";

export interface NotificationEntity {
  id: string;
  userId: string;
  orderId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  eventKey: string;
  createdAt: Date;
  readAt: Date | null;
}

export interface CreateNotificationInput {
  userId: string;
  orderId: string;
  type: NotificationType;
  title: string;
  message: string;
  eventKey: string;
  createdAt?: Date;
}

export interface NotificationRepository {
  createIdempotent(input: CreateNotificationInput): Promise<{
    notification: NotificationEntity;
    created: boolean;
  }>;
  listByUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: NotificationEntity[]; total: number; unreadCount: number }>;
  markAsRead(
    id: string,
    userId: string,
    now: Date,
  ): Promise<NotificationEntity | null>;
  markAllAsRead(userId: string, now: Date): Promise<number>;
}

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createIdempotent(input: CreateNotificationInput): Promise<{
    notification: NotificationEntity;
    created: boolean;
  }> {
    const existing = await this.prisma.notification.findUnique({
      where: { eventKey: input.eventKey },
    });
    if (existing) {
      return { notification: existing, created: false };
    }

    try {
      const row = await this.prisma.notification.create({
        data: {
          id: randomUUID(),
          userId: input.userId,
          orderId: input.orderId,
          type: input.type,
          title: input.title,
          message: input.message,
          eventKey: input.eventKey,
          isRead: false,
          createdAt: input.createdAt ?? new Date(),
        },
      });
      return { notification: row, created: true };
    } catch (err) {
      // Handle race on unique event_key cleanly (P2002).
      const code = (err as { code?: string })?.code;
      if (code === "P2002") {
        const retry = await this.prisma.notification.findUniqueOrThrow({
          where: { eventKey: input.eventKey },
        });
        return { notification: retry, created: false };
      }
      throw err;
    }
  }

  async listByUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: NotificationEntity[]; total: number; unreadCount: number }> {
    const skip = (page - 1) * limit;
    const [items, total, unreadCount] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip,
        take: limit,
      }),
      this.prisma.notification.count({ where: { userId } }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    return { items, total, unreadCount };
  }

  async markAsRead(
    id: string,
    userId: string,
    now: Date,
  ): Promise<NotificationEntity | null> {
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId },
    });
    if (!existing) return null;
    if (existing.isRead) return existing;

    return this.prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true, readAt: now },
    });
  }

  async markAllAsRead(userId: string, now: Date): Promise<number> {
    const res = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: now },
    });
    return res.count;
  }
}

export class InMemoryNotificationRepository implements NotificationRepository {
  private readonly items: NotificationEntity[] = [];

  async createIdempotent(input: CreateNotificationInput) {
    const existing = this.items.find((n) => n.eventKey === input.eventKey);
    if (existing) return { notification: existing, created: false };

    const notification: NotificationEntity = {
      id: randomUUID(),
      userId: input.userId,
      orderId: input.orderId,
      type: input.type,
      title: input.title,
      message: input.message,
      isRead: false,
      eventKey: input.eventKey,
      createdAt: input.createdAt ?? new Date(),
      readAt: null,
    };
    this.items.push(notification);
    return { notification, created: true };
  }

  async listByUser(userId: string, page: number, limit: number) {
    const owned = this.items
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const unreadCount = owned.filter((n) => !n.isRead).length;
    const start = (page - 1) * limit;
    return {
      items: owned.slice(start, start + limit),
      total: owned.length,
      unreadCount,
    };
  }

  async markAsRead(id: string, userId: string, now: Date) {
    const item = this.items.find((n) => n.id === id && n.userId === userId);
    if (!item) return null;
    if (!item.isRead) {
      item.isRead = true;
      item.readAt = now;
    }
    return item;
  }

  async markAllAsRead(userId: string, now: Date) {
    let count = 0;
    for (const item of this.items) {
      if (item.userId === userId && !item.isRead) {
        item.isRead = true;
        item.readAt = now;
        count += 1;
      }
    }
    return count;
  }
}
