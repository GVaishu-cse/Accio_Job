import type { OrderStatus } from "@twiggy-genie/database";

export interface OrderUpdateEvent {
  orderId: string;
  userId: string;
  status: OrderStatus;
  updatedAt: string;
  isSimulated: boolean;
}

type OrderEventListener = (event: OrderUpdateEvent) => void;

/**
 * Lightweight user- and order-scoped in-process event bus for real-time SSE updates.
 * Every subscriber is keyed by `(orderId, userId)` so cross-user leaks are impossible.
 */
export class OrderEventBus {
  private readonly listeners = new Map<string, Set<OrderEventListener>>();

  private key(orderId: string, userId: string): string {
    return `${userId}:${orderId}`;
  }

  subscribe(
    orderId: string,
    userId: string,
    listener: OrderEventListener,
  ): () => void {
    const k = this.key(orderId, userId);
    let set = this.listeners.get(k);
    if (!set) {
      set = new Set();
      this.listeners.set(k, set);
    }
    set.add(listener);
    return () => {
      const current = this.listeners.get(k);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(k);
      }
    };
  }

  publish(event: OrderUpdateEvent): void {
    const k = this.key(event.orderId, event.userId);
    const set = this.listeners.get(k);
    if (!set) return;
    for (const listener of set) {
      try {
        listener(event);
      } catch {
        // Isolate subscriber errors so other listeners continue receiving updates.
      }
    }
  }
}
