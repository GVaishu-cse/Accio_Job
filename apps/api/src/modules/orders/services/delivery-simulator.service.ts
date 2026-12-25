import { OrderStatus } from "@twiggy-genie/database";
import type { OrderRepository } from "../order.repository.js";
import type { OrderLifecycleService } from "./order-lifecycle.service.js";

export interface DeliverySimulatorConfig {
  enabled: boolean;
  pollIntervalMs: number;
  acceptDelaySeconds: number;
  preparingDelaySeconds: number;
  outForDeliveryDelaySeconds: number;
  deliveryDelaySeconds: number;
}

export interface SimulatorTickResult {
  checked: number;
  advanced: number;
  skipped: number;
  transitions: Array<{
    orderId: string;
    from: OrderStatus;
    to: OrderStatus;
  }>;
}

/**
 * Durable DB-polling delivery lifecycle simulator.
 * Advances orders strictly along:
 *   PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
 * Never advances CANCELLED or DELIVERED orders.
 * Uses conditional atomic status updates in the repository so multiple
 * workers cannot double-advance the same order.
 */
export type SimulatorTransitionHook = (event: {
  orderId: string;
  userId: string;
  orderNumber: string;
  restaurantName: string;
  from: OrderStatus;
  to: OrderStatus;
  occurredAt: Date;
}) => Promise<void> | void;

export class DeliverySimulatorService {
  private timer: NodeJS.Timeout | null = null;
  private isTickRunning = false;

  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly lifecycleService: OrderLifecycleService,
    private readonly config: DeliverySimulatorConfig,
    private readonly logError?: (err: unknown) => void,
    private readonly onTransitioned?: SimulatorTransitionHook,
  ) {}

  getInitialNextTransitionAt(placedAt: Date): Date | null {
    if (!this.config.enabled) return null;
    return new Date(placedAt.getTime() + this.config.acceptDelaySeconds * 1000);
  }

  private getDelaySecondsAfterTransition(nextStatus: OrderStatus): number | null {
    switch (nextStatus) {
      case OrderStatus.ACCEPTED:
        return this.config.preparingDelaySeconds;
      case OrderStatus.PREPARING:
        return this.config.outForDeliveryDelaySeconds;
      case OrderStatus.OUT_FOR_DELIVERY:
        return this.config.deliveryDelaySeconds;
      default:
        return null;
    }
  }

  /**
   * Executes one deterministic polling sweep. Safe to call directly in tests.
   */
  async tick(now = new Date(), batchSize = 50): Promise<SimulatorTickResult> {
    if (this.isTickRunning) {
      return { checked: 0, advanced: 0, skipped: 0, transitions: [] };
    }
    this.isTickRunning = true;

    const result: SimulatorTickResult = {
      checked: 0,
      advanced: 0,
      skipped: 0,
      transitions: [],
    };

    try {
      const dueOrders = await this.orderRepository.findOrdersDueForSimulation(
        now,
        batchSize,
      );
      result.checked = dueOrders.length;

      for (const order of dueOrders) {
        if (this.lifecycleService.isTerminalStatus(order.status)) {
          result.skipped += 1;
          continue;
        }

        const nextStatus = this.lifecycleService.getNextSimulatedStatus(
          order.status,
        );
        if (!nextStatus) {
          result.skipped += 1;
          continue;
        }

        // Enforce restaurant availability before accepting an order.
        if (
          order.status === OrderStatus.PLACED &&
          nextStatus === OrderStatus.ACCEPTED
        ) {
          const isOpen = await this.orderRepository.isRestaurantOpen(
            order.restaurantId,
          );
          if (!isOpen) {
            result.skipped += 1;
            continue;
          }
        }

        const nextDelaySec = this.getDelaySecondsAfterTransition(nextStatus);
        const nextTransitionAt =
          nextDelaySec !== null
            ? new Date(now.getTime() + nextDelaySec * 1000)
            : null;

        const advanced = await this.orderRepository.advanceOrderStatusAtomic({
          orderId: order.id,
          expectedCurrentStatus: order.status,
          nextStatus,
          description: `${this.lifecycleService.getTransitionDescription(nextStatus)} (simulated)`,
          metadata: { simulator: true },
          now,
          nextTransitionAt,
        });

        if (advanced) {
          result.advanced += 1;
          result.transitions.push({
            orderId: order.id,
            from: order.status,
            to: nextStatus,
          });
          if (this.onTransitioned) {
            try {
              await this.onTransitioned({
                orderId: order.id,
                userId: order.userId,
                orderNumber: order.orderNumber,
                restaurantName: order.restaurantName,
                from: order.status,
                to: nextStatus,
                occurredAt: now,
              });
            } catch (hookErr) {
              this.logError?.(hookErr);
            }
          }
        } else {
          result.skipped += 1;
        }
      }
    } finally {
      this.isTickRunning = false;
    }

    return result;
  }

  start(): void {
    if (!this.config.enabled || this.timer) return;
    this.timer = setInterval(() => {
      void this.tick().catch((err) => {
        this.logError?.(err);
      });
    }, this.config.pollIntervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
