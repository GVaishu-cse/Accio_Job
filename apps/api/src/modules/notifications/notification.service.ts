import { NotificationType, OrderStatus } from "@twiggy-genie/database";
import { NotFoundError } from "../../shared/errors/app-error.js";
import { buildPaginationMeta, type PaginationMeta } from "../../shared/utils/response.js";
import type {
  NotificationEntity,
  NotificationRepository,
} from "./notification.repository.js";

export interface SafeNotification {
  id: string;
  orderId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}

function toSafeNotification(n: NotificationEntity): SafeNotification {
  return {
    id: n.id,
    orderId: n.orderId,
    type: n.type,
    title: n.title,
    message: n.message,
    isRead: n.isRead,
    createdAt: n.createdAt.toISOString(),
    readAt: n.readAt ? n.readAt.toISOString() : null,
  };
}

function mapStatusToNotificationMeta(
  status: OrderStatus,
  orderNumber: string,
  restaurantName: string,
): { type: NotificationType; title: string; message: string } {
  switch (status) {
    case OrderStatus.PLACED:
      return {
        type: NotificationType.ORDER_PLACED,
        title: `Order ${orderNumber} placed`,
        message: `We sent your order to ${restaurantName} and are awaiting confirmation.`,
      };
    case OrderStatus.ACCEPTED:
      return {
        type: NotificationType.ORDER_ACCEPTED,
        title: `Order ${orderNumber} accepted`,
        message: `${restaurantName} accepted your order. Preparation will begin shortly (simulated).`,
      };
    case OrderStatus.PREPARING:
      return {
        type: NotificationType.ORDER_PREPARING,
        title: `Preparing order ${orderNumber}`,
        message: `${restaurantName} is preparing your dishes (simulated progress).`,
      };
    case OrderStatus.OUT_FOR_DELIVERY:
      return {
        type: NotificationType.ORDER_OUT_FOR_DELIVERY,
        title: `Order ${orderNumber} out for delivery`,
        message: `Your order from ${restaurantName} is on its way (simulated progress).`,
      };
    case OrderStatus.DELIVERED:
      return {
        type: NotificationType.ORDER_DELIVERED,
        title: `Order ${orderNumber} delivered`,
        message: `Your order from ${restaurantName} has been marked delivered (simulated).`,
      };
    case OrderStatus.CANCELLED:
      return {
        type: NotificationType.ORDER_CANCELLED,
        title: `Order ${orderNumber} cancelled`,
        message: `Your order from ${restaurantName} has been cancelled.`,
      };
  }
}

export class NotificationService {
  constructor(private readonly repository: NotificationRepository) {}

  async createOrderLifecycleNotification(params: {
    userId: string;
    orderId: string;
    orderNumber: string;
    restaurantName: string;
    status: OrderStatus;
    createdAt?: Date;
  }): Promise<{ notification: SafeNotification; created: boolean }> {
    const meta = mapStatusToNotificationMeta(
      params.status,
      params.orderNumber,
      params.restaurantName,
    );
    // Unique deterministic event key prevents duplicate notifications across retries/workers.
    const eventKey = `order:${params.orderId}:${params.status}`;
    const res = await this.repository.createIdempotent({
      userId: params.userId,
      orderId: params.orderId,
      type: meta.type,
      title: meta.title,
      message: meta.message,
      eventKey,
      createdAt: params.createdAt,
    });
    return { notification: toSafeNotification(res.notification), created: res.created };
  }

  async listForUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{
    notifications: SafeNotification[];
    unreadCount: number;
    meta: PaginationMeta & { unreadCount: number };
  }> {
    const { items, total, unreadCount } = await this.repository.listByUser(
      userId,
      page,
      limit,
    );
    const pagination = buildPaginationMeta(page, limit, total);
    return {
      notifications: items.map(toSafeNotification),
      unreadCount,
      meta: { ...pagination, unreadCount },
    };
  }

  async markRead(
    notificationId: string,
    userId: string,
    now = new Date(),
  ): Promise<SafeNotification> {
    const updated = await this.repository.markAsRead(notificationId, userId, now);
    if (!updated) {
      throw new NotFoundError("Notification not found");
    }
    return toSafeNotification(updated);
  }

  async markAllRead(
    userId: string,
    now = new Date(),
  ): Promise<{ updatedCount: number }> {
    const updatedCount = await this.repository.markAllAsRead(userId, now);
    return { updatedCount };
  }
}
