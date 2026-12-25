import { OrderStatus } from "@twiggy-genie/database";
import { ConflictError } from "../../../shared/errors/app-error.js";

/**
 * Deterministic order state machine.
 * Allowed forward lifecycle:
 *   PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
 * Allowed customer cancellation:
 *   PLACED -> CANCELLED
 */
const ALLOWED_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  [OrderStatus.PLACED]: [OrderStatus.ACCEPTED, OrderStatus.CANCELLED],
  [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING],
  [OrderStatus.PREPARING]: [OrderStatus.OUT_FOR_DELIVERY],
  [OrderStatus.OUT_FOR_DELIVERY]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELLED]: [],
};

const NEXT_SIMULATED_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  [OrderStatus.PLACED]: OrderStatus.ACCEPTED,
  [OrderStatus.ACCEPTED]: OrderStatus.PREPARING,
  [OrderStatus.PREPARING]: OrderStatus.OUT_FOR_DELIVERY,
  [OrderStatus.OUT_FOR_DELIVERY]: OrderStatus.DELIVERED,
};

const TRANSITION_DESCRIPTIONS: Record<OrderStatus, string> = {
  [OrderStatus.PLACED]: "Order placed after user confirmation.",
  [OrderStatus.ACCEPTED]: "Restaurant accepted the order.",
  [OrderStatus.PREPARING]: "Restaurant is preparing your food.",
  [OrderStatus.OUT_FOR_DELIVERY]: "Order is out for delivery.",
  [OrderStatus.DELIVERED]: "Order delivered successfully.",
  [OrderStatus.CANCELLED]: "Order cancelled by customer.",
};

export class OrderLifecycleService {
  canTransition(from: OrderStatus, to: OrderStatus): boolean {
    const allowed = ALLOWED_TRANSITIONS[from] ?? [];
    return allowed.includes(to);
  }

  assertValidTransition(from: OrderStatus, to: OrderStatus): void {
    if (!this.canTransition(from, to)) {
      throw new ConflictError(
        `Invalid order status transition from ${from} to ${to}.`,
        "ORDER_INVALID_STATUS_TRANSITION",
        { from, to },
      );
    }
  }

  getNextSimulatedStatus(current: OrderStatus): OrderStatus | null {
    return NEXT_SIMULATED_STATUS[current] ?? null;
  }

  getTransitionDescription(status: OrderStatus): string {
    return TRANSITION_DESCRIPTIONS[status];
  }

  isTerminalStatus(status: OrderStatus): boolean {
    return status === OrderStatus.DELIVERED || status === OrderStatus.CANCELLED;
  }

  getTimestampFieldForStatus(
    status: OrderStatus,
  ):
    | "placedAt"
    | "acceptedAt"
    | "preparingAt"
    | "outForDeliveryAt"
    | "deliveredAt"
    | "cancelledAt" {
    switch (status) {
      case OrderStatus.PLACED:
        return "placedAt";
      case OrderStatus.ACCEPTED:
        return "acceptedAt";
      case OrderStatus.PREPARING:
        return "preparingAt";
      case OrderStatus.OUT_FOR_DELIVERY:
        return "outForDeliveryAt";
      case OrderStatus.DELIVERED:
        return "deliveredAt";
      case OrderStatus.CANCELLED:
        return "cancelledAt";
    }
  }
}
