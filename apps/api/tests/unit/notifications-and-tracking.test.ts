import { OrderStatus } from "@twiggy-genie/database";
import { describe, expect, it, vi } from "vitest";
import { InMemoryNotificationRepository } from "../../src/modules/notifications/notification.repository.js";
import { NotificationService } from "../../src/modules/notifications/notification.service.js";
import { OrderEventBus } from "../../src/modules/orders/services/order-event-bus.js";

describe("Phase 10: NotificationService & OrderEventBus", () => {
  it("creates idempotent notifications keyed by order+status and prevents duplicates", async () => {
    const repo = new InMemoryNotificationRepository();
    const service = new NotificationService(repo);

    const first = await service.createOrderLifecycleNotification({
      userId: "user-1",
      orderId: "order-1",
      orderNumber: "TG-20261225-AAA",
      restaurantName: "Chaat Hub 1",
      status: OrderStatus.PLACED,
    });
    const duplicate = await service.createOrderLifecycleNotification({
      userId: "user-1",
      orderId: "order-1",
      orderNumber: "TG-20261225-AAA",
      restaurantName: "Chaat Hub 1",
      status: OrderStatus.PLACED,
    });

    expect(first.created).toBe(true);
    expect(duplicate.created).toBe(false);
    expect(duplicate.notification.id).toBe(first.notification.id);

    const list = await service.listForUser("user-1", 1, 20);
    expect(list.notifications).toHaveLength(1);
    expect(list.unreadCount).toBe(1);
  });

  it("enforces user isolation on notification list, markRead, and markAllRead", async () => {
    const repo = new InMemoryNotificationRepository();
    const service = new NotificationService(repo);

    const n1 = await service.createOrderLifecycleNotification({
      userId: "user-a",
      orderId: "order-a",
      orderNumber: "TG-A",
      restaurantName: "Spice Kitchen",
      status: OrderStatus.ACCEPTED,
    });
    await service.createOrderLifecycleNotification({
      userId: "user-a",
      orderId: "order-a",
      orderNumber: "TG-A",
      restaurantName: "Spice Kitchen",
      status: OrderStatus.PREPARING,
    });

    const otherList = await service.listForUser("user-b", 1, 20);
    expect(otherList.notifications).toHaveLength(0);

    await expect(
      service.markRead(n1.notification.id, "user-b"),
    ).rejects.toThrow("Notification not found");

    const markAllOther = await service.markAllRead("user-b");
    expect(markAllOther.updatedCount).toBe(0);

    const markedOne = await service.markRead(n1.notification.id, "user-a");
    expect(markedOne.isRead).toBe(true);

    const markAll = await service.markAllRead("user-a");
    expect(markAll.updatedCount).toBe(1);

    const finalList = await service.listForUser("user-a", 1, 20);
    expect(finalList.unreadCount).toBe(0);
  });

  it("delivers OrderEventBus updates only to matching (userId, orderId) subscribers", () => {
    const bus = new OrderEventBus();
    const ownerFn = vi.fn();
    const otherUserFn = vi.fn();

    const unsubOwner = bus.subscribe("ord-1", "user-1", ownerFn);
    const unsubOther = bus.subscribe("ord-1", "user-2", otherUserFn);

    bus.publish({
      orderId: "ord-1",
      userId: "user-1",
      status: OrderStatus.PREPARING,
      updatedAt: new Date().toISOString(),
      isSimulated: true,
    });

    expect(ownerFn).toHaveBeenCalledTimes(1);
    expect(otherUserFn).not.toHaveBeenCalled();

    unsubOwner();
    unsubOther();

    bus.publish({
      orderId: "ord-1",
      userId: "user-1",
      status: OrderStatus.OUT_FOR_DELIVERY,
      updatedAt: new Date().toISOString(),
      isSimulated: true,
    });
    expect(ownerFn).toHaveBeenCalledTimes(1);
  });
});
