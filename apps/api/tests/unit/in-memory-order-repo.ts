import { randomUUID } from "node:crypto";
import { CartStatus, OrderStatus } from "@twiggy-genie/database";
import {
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
} from "../../src/shared/errors/app-error.js";
import { generateOrderNumber } from "../../src/modules/orders/confirmation-token.js";
import {
  buildAddressSnapshot,
  canonicalJson,
  type CreateConfirmationInput,
  type OrderRepository,
  type PlaceOrderTransactionInput,
} from "../../src/modules/orders/order.repository.js";
import type {
  CartSnapshot,
  ListOrdersFilter,
  OrderConfirmationRecord,
  OrderRecord,
  PricingSnapshot,
} from "../../src/modules/orders/order.types.js";
import type { OrderLifecycleService } from "../../src/modules/orders/services/order-lifecycle.service.js";
import type { DatasetCommerceDatabase } from "./commerce-dataset-db.js";
import type { InMemoryDatabase } from "./in-memory-db.js";

/**
 * Faithful transactional in-memory OrderRepository mirroring PrismaOrderRepository
 * semantics (locking, atomic single-use confirmation consumption, snapshots, CAS simulator).
 */
export class InMemoryOrderRepository implements OrderRepository {
  public readonly confirmationsByHash = new Map<string, OrderConfirmationRecord>();
  public readonly ordersById = new Map<string, OrderRecord>();
  private readonly locks = new Map<string, Promise<void>>();

  constructor(
    private readonly userDb: InMemoryDatabase,
    private readonly commerceDb: DatasetCommerceDatabase,
  ) {}

  private async withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(key, prev.then(() => next));
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private cloneOrder(o: OrderRecord): OrderRecord {
    return {
      ...o,
      restaurant: { ...o.restaurant },
      deliveryAddressSnapshot: { ...o.deliveryAddressSnapshot },
      items: o.items.map((i) => ({ ...i })),
      statusHistory: o.statusHistory.map((h) => ({ ...h })),
      cancellation: o.cancellation ? { ...o.cancellation } : null,
    };
  }

  async createConfirmation(
    input: CreateConfirmationInput,
  ): Promise<OrderConfirmationRecord> {
    const rec: OrderConfirmationRecord = {
      id: randomUUID(),
      confirmationIdHash: input.confirmationIdHash,
      userId: input.userId,
      cartId: input.cartId,
      restaurantId: input.restaurantId,
      deliveryAddressId: input.deliveryAddressId,
      pricingSnapshot: structuredClone(input.pricingSnapshot),
      cartSnapshot: structuredClone(input.cartSnapshot),
      addressSnapshot: structuredClone(input.addressSnapshot),
      specialInstructions: input.specialInstructions,
      estimatedDeliveryMinutes: input.estimatedDeliveryMinutes,
      requiresHighValueApproval: input.requiresHighValueApproval,
      highValueApprovedAt: null,
      expiresAt: input.expiresAt,
      consumedAt: null,
      revokedAt: null,
      createdAt: new Date(),
    };
    this.confirmationsByHash.set(rec.confirmationIdHash, rec);
    return structuredClone(rec);
  }

  async findConfirmationByHash(
    hash: string,
  ): Promise<OrderConfirmationRecord | null> {
    const rec = this.confirmationsByHash.get(hash);
    return rec ? structuredClone(rec) : null;
  }

  async approveHighValueConfirmation(params: {
    confirmationIdHash: string;
    userId: string;
    now: Date;
  }): Promise<OrderConfirmationRecord> {
    return this.withLock(params.confirmationIdHash, async () => {
      const existing = this.confirmationsByHash.get(params.confirmationIdHash);
      if (!existing || existing.userId !== params.userId) {
        throw new NotFoundError("Order confirmation not found");
      }
      if (existing.revokedAt !== null) {
        throw new ConflictError(
          "This confirmation has been revoked.",
          "ORDER_CONFIRMATION_REVOKED",
        );
      }
      if (existing.consumedAt !== null) {
        throw new ConflictError(
          "This confirmation has already been used.",
          "ORDER_CONFIRMATION_ALREADY_USED",
        );
      }
      if (existing.expiresAt <= params.now) {
        throw new ConflictError(
          "This confirmation has expired. Please preview your order again.",
          "ORDER_CONFIRMATION_EXPIRED",
        );
      }
      if (!existing.requiresHighValueApproval) {
        throw new UnprocessableEntityError(
          "This order does not require high-value approval.",
          "ORDER_HIGH_VALUE_APPROVAL_NOT_REQUIRED",
        );
      }
      existing.highValueApprovedAt = params.now;
      return structuredClone(existing);
    });
  }

  async placeOrderFromConfirmationAtomic(
    input: PlaceOrderTransactionInput,
  ): Promise<OrderRecord> {
    return this.withLock(input.userId, async () =>
      this.withLock(input.confirmationIdHash, async () => {
        const confirmation = this.confirmationsByHash.get(
          input.confirmationIdHash,
        );
        if (!confirmation || confirmation.userId !== input.userId) {
          throw new UnprocessableEntityError(
            "Invalid order confirmation ID.",
            "ORDER_CONFIRMATION_INVALID",
          );
        }
        if (confirmation.revokedAt !== null) {
          throw new ConflictError(
            "This order confirmation has been revoked.",
            "ORDER_CONFIRMATION_REVOKED",
          );
        }
        if (confirmation.consumedAt !== null) {
          throw new ConflictError(
            "This order confirmation has already been used.",
            "ORDER_CONFIRMATION_ALREADY_USED",
          );
        }
        if (confirmation.expiresAt <= input.now) {
          throw new ConflictError(
            "This order confirmation has expired. Please generate a new order preview.",
            "ORDER_CONFIRMATION_EXPIRED",
          );
        }
        if (
          confirmation.requiresHighValueApproval &&
          confirmation.highValueApprovedAt === null
        ) {
          throw new UnprocessableEntityError(
            "Explicit high-value approval is required for orders above ₹2,000.00.",
            "ORDER_HIGH_VALUE_APPROVAL_REQUIRED",
          );
        }

        const activeCartId = this.commerceDb.activeCartByUser.get(input.userId);
        const cart = activeCartId ? this.commerceDb.carts.get(activeCartId) : null;
        if (!cart || cart.id !== confirmation.cartId || cart.status !== CartStatus.ACTIVE) {
          throw new ConflictError(
            "Your cart has changed or is no longer active. Please preview your order again.",
            "ORDER_CART_CHANGED",
          );
        }

        const cartItems = [...this.commerceDb.cartItems.values()]
          .filter((i) => i.cartId === cart.id)
          .sort((a, b) => a.dishId.localeCompare(b.dishId));
        if (cartItems.length === 0) {
          throw new ConflictError(
            "Your cart is empty.",
            "ORDER_CART_CHANGED",
          );
        }

        const restaurant = this.commerceDb.restaurants.get(
          confirmation.restaurantId,
        );
        if (!restaurant || !restaurant.is_open) {
          throw new UnprocessableEntityError(
            "Restaurant is currently closed and cannot accept orders.",
            "ORDER_RESTAURANT_CLOSED",
          );
        }

        const address = this.userDb.addresses.get(confirmation.deliveryAddressId);
        if (!address || address.userId !== input.userId) {
          throw new NotFoundError("Delivery address not found");
        }
        const liveAddressSnapshot = buildAddressSnapshot(address);
        if (
          canonicalJson(liveAddressSnapshot) !==
          canonicalJson(confirmation.addressSnapshot)
        ) {
          throw new ConflictError(
            "Delivery address was modified after preview. Please preview your order again.",
            "ORDER_ADDRESS_CHANGED",
          );
        }

        const profile = this.userDb.profilesByUserId.get(input.userId);
        if (!profile) {
          throw new UnprocessableEntityError(
            "Your dietary profile is missing. Cannot verify order safety.",
            "PROFILE_MISSING",
          );
        }

        const liveDishes = cartItems.map((ci) => {
          const d = this.commerceDb.dishes.get(ci.dishId);
          if (!d) throw new NotFoundError(`Dish "${ci.dishId}" not found`);
          return { ci, d };
        });

        for (const { d } of liveDishes) {
          const safety = input.foodSafetyService.evaluateDishSafety(
            {
              id: d.id,
              name: d.name,
              vegType: d.veg_type,
              jainFriendly: d.jain_friendly,
              allergens: d.allergens,
            },
            {
              diet: profile.diet,
              allergens: profile.allergens,
            },
          );
          if (!safety.safe) {
            const first = safety.violations[0];
            throw new UnprocessableEntityError(
              first?.message ?? "Order contains unsafe item.",
              first?.code === "DISH_ALLERGEN_RESTRICTION"
                ? "ORDER_ALLERGEN_RESTRICTION"
                : first?.code === "DISH_DIET_RESTRICTION"
                  ? "ORDER_DIET_RESTRICTION"
                  : "MISSING_SAFETY_METADATA",
              { violations: safety.violations },
            );
          }
        }

        const livePricing = input.pricingService.calculateOrderPricing(
          liveDishes.map(({ ci, d }) => ({
            id: ci.id,
            dishId: d.id,
            quantity: ci.quantity,
            unitPrice: d.price.toFixed(2),
          })),
        );
        const pricedByItemId = new Map(livePricing.items.map((p) => [p.id, p]));
        const liveCartSnapshot: CartSnapshot = {
          cartId: cart.id,
          restaurantId: cart.restaurantId,
          items: liveDishes
            .map(({ ci, d }) => ({
              dishId: d.id,
              dishName: d.name,
              quantity: ci.quantity,
              unitPrice: pricedByItemId.get(ci.id)?.unitPrice ?? d.price.toFixed(2),
              itemSubtotal: pricedByItemId.get(ci.id)?.subtotal ?? "0.00",
            }))
            .sort((a, b) => a.dishId.localeCompare(b.dishId)),
        };

        const confirmedPricing = confirmation.pricingSnapshot as PricingSnapshot;
        const normalizedConfirmedCart = {
          ...confirmation.cartSnapshot,
          items: [...confirmation.cartSnapshot.items].sort((a, b) =>
            a.dishId.localeCompare(b.dishId),
          ),
        };

        const liveComposition = liveCartSnapshot.items.map((i) => ({
          dishId: i.dishId,
          quantity: i.quantity,
        }));
        const confirmedComposition = normalizedConfirmedCart.items.map((i) => ({
          dishId: i.dishId,
          quantity: i.quantity,
        }));

        if (canonicalJson(liveComposition) !== canonicalJson(confirmedComposition)) {
          throw new ConflictError(
            "Your cart items changed after preview. Please preview your order again.",
            "ORDER_CART_CHANGED",
          );
        }

        if (livePricing.total !== confirmedPricing.total) {
          throw new ConflictError(
            "Order pricing changed after preview. Please preview your order again.",
            "ORDER_PRICE_CHANGED",
          );
        }

        if (
          canonicalJson(liveCartSnapshot) !==
          canonicalJson(normalizedConfirmedCart)
        ) {
          throw new ConflictError(
            "Your cart items changed after preview. Please preview your order again.",
            "ORDER_CART_CHANGED",
          );
        }

        // Atomic consumption.
        confirmation.consumedAt = input.now;

        const orderId = randomUUID();
        const order: OrderRecord = {
          id: orderId,
          orderNumber: generateOrderNumber(input.now),
          userId: input.userId,
          restaurantId: restaurant.id,
          deliveryAddressId: address.id,
          deliveryAddressSnapshot: liveAddressSnapshot,
          confirmationId: confirmation.id,
          status: OrderStatus.PLACED,
          subtotal: livePricing.subtotal,
          deliveryFee: livePricing.deliveryFee,
          platformFee: livePricing.platformFee,
          tax: livePricing.tax,
          discount: livePricing.discount,
          total: livePricing.total,
          currency: livePricing.currency,
          specialInstructions: confirmation.specialInstructions,
          estimatedDeliveryMinutes: confirmation.estimatedDeliveryMinutes,
          simulatorNextTransitionAt: input.simulatorInitialTransitionAt,
          placedAt: input.now,
          acceptedAt: null,
          preparingAt: null,
          outForDeliveryAt: null,
          deliveredAt: null,
          cancelledAt: null,
          createdAt: input.now,
          updatedAt: input.now,
          restaurant: {
            id: restaurant.id,
            name: restaurant.name,
            city: restaurant.city,
            cuisine: restaurant.cuisine,
          },
          items: liveCartSnapshot.items.map((i) => ({
            id: randomUUID(),
            orderId,
            dishId: i.dishId,
            dishNameSnapshot: i.dishName,
            quantity: i.quantity,
            unitPriceSnapshot: i.unitPrice,
            itemSubtotal: i.itemSubtotal,
            createdAt: input.now,
          })),
          statusHistory: [
            {
              id: randomUUID(),
              orderId,
              previousStatus: null,
              newStatus: OrderStatus.PLACED,
              description: "Order placed after user confirmation.",
              metadata: {
                highValueApproved: confirmation.highValueApprovedAt !== null,
              },
              createdAt: input.now,
            },
          ],
          cancellation: null,
        };

        this.ordersById.set(orderId, order);
        cart.status = CartStatus.CHECKED_OUT;
        this.commerceDb.activeCartByUser.delete(input.userId);

        return this.cloneOrder(order);
      }),
    );
  }

  async listOrdersByUser(
    userId: string,
    filter: ListOrdersFilter,
  ): Promise<{ items: OrderRecord[]; total: number }> {
    let list = [...this.ordersById.values()].filter((o) => o.userId === userId);
    if (filter.status) list = list.filter((o) => o.status === filter.status);
    if (filter.fromDate) list = list.filter((o) => o.placedAt >= filter.fromDate!);
    if (filter.toDate) list = list.filter((o) => o.placedAt <= filter.toDate!);
    list.sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime());
    const start = (filter.page - 1) * filter.limit;
    return {
      items: list.slice(start, start + filter.limit).map((o) => this.cloneOrder(o)),
      total: list.length,
    };
  }

  async findOrderByIdForUser(
    orderId: string,
    userId: string,
  ): Promise<OrderRecord | null> {
    const o = this.ordersById.get(orderId);
    return o && o.userId === userId ? this.cloneOrder(o) : null;
  }

  async cancelOrderAtomic(params: {
    orderId: string;
    userId: string;
    reason: string;
    now: Date;
    lifecycleService: OrderLifecycleService;
  }): Promise<OrderRecord> {
    return this.withLock(params.orderId, async () => {
      const existing = this.ordersById.get(params.orderId);
      if (!existing || existing.userId !== params.userId) {
        throw new NotFoundError("Order not found");
      }
      if (existing.status !== OrderStatus.PLACED) {
        throw new ConflictError(
          `Orders in ${existing.status} state cannot be cancelled by the customer.`,
          "ORDER_CANNOT_CANCEL",
        );
      }
      params.lifecycleService.assertValidTransition(
        existing.status,
        OrderStatus.CANCELLED,
      );
      existing.status = OrderStatus.CANCELLED;
      existing.cancelledAt = params.now;
      existing.simulatorNextTransitionAt = null;
      existing.updatedAt = params.now;
      existing.cancellation = {
        id: randomUUID(),
        orderId: existing.id,
        userId: params.userId,
        reason: params.reason,
        cancelledAt: params.now,
      };
      existing.statusHistory.push({
        id: randomUUID(),
        orderId: existing.id,
        previousStatus: OrderStatus.PLACED,
        newStatus: OrderStatus.CANCELLED,
        description: "Order cancelled by customer.",
        metadata: { reason: params.reason },
        createdAt: params.now,
      });
      return this.cloneOrder(existing);
    });
  }

  async findOrdersDueForSimulation(
    now: Date,
    limit: number,
  ): Promise<
    Array<{
      id: string;
      status: OrderStatus;
      restaurantId: string;
      userId: string;
      orderNumber: string;
      restaurantName: string;
    }>
  > {
    return [...this.ordersById.values()]
      .filter(
        (o) =>
          o.status !== OrderStatus.DELIVERED &&
          o.status !== OrderStatus.CANCELLED &&
          o.simulatorNextTransitionAt !== null &&
          o.simulatorNextTransitionAt <= now,
      )
      .sort(
        (a, b) =>
          (a.simulatorNextTransitionAt?.getTime() ?? 0) -
          (b.simulatorNextTransitionAt?.getTime() ?? 0),
      )
      .slice(0, limit)
      .map((o) => ({
        id: o.id,
        status: o.status,
        restaurantId: o.restaurantId,
        userId: o.userId,
        orderNumber: o.orderNumber,
        restaurantName: o.restaurant.name,
      }));
  }

  async isRestaurantOpen(restaurantId: string): Promise<boolean> {
    return this.commerceDb.restaurants.get(restaurantId)?.is_open === true;
  }

  async advanceOrderStatusAtomic(params: {
    orderId: string;
    expectedCurrentStatus: OrderStatus;
    nextStatus: OrderStatus;
    description: string;
    metadata?: Record<string, unknown>;
    now: Date;
    nextTransitionAt: Date | null;
  }): Promise<boolean> {
    return this.withLock(params.orderId, async () => {
      const existing = this.ordersById.get(params.orderId);
      if (!existing || existing.status !== params.expectedCurrentStatus) {
        return false;
      }
      existing.status = params.nextStatus;
      existing.simulatorNextTransitionAt = params.nextTransitionAt;
      existing.updatedAt = params.now;
      if (params.nextStatus === OrderStatus.ACCEPTED) existing.acceptedAt = params.now;
      if (params.nextStatus === OrderStatus.PREPARING) existing.preparingAt = params.now;
      if (params.nextStatus === OrderStatus.OUT_FOR_DELIVERY) existing.outForDeliveryAt = params.now;
      if (params.nextStatus === OrderStatus.DELIVERED) existing.deliveredAt = params.now;
      existing.statusHistory.push({
        id: randomUUID(),
        orderId: existing.id,
        previousStatus: params.expectedCurrentStatus,
        newStatus: params.nextStatus,
        description: params.description,
        metadata: params.metadata ?? null,
        createdAt: params.now,
      });
      return true;
    });
  }
}
