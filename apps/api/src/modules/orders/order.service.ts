import type { OrderStatus } from "@twiggy-genie/database";
import {
  NotFoundError,
  UnprocessableEntityError,
} from "../../shared/errors/app-error.js";
import {
  buildPaginationMeta,
  type PaginationMeta,
} from "../../shared/utils/response.js";
import type { AddressesRepository } from "../addresses/addresses.repository.js";
import type { CartRepository } from "../cart/cart.repository.js";
import {
  estimateDeliveryEta,
  type DeliveryEtaConfig,
} from "../delivery/delivery-eta.service.js";
import type { FoodSafetyService } from "../food-safety/food-safety.service.js";
import type { PricingService } from "../pricing/pricing.service.js";
import type { ProfileRepository } from "../profile/profile.repository.js";
import type { RestaurantRepository } from "../restaurants/restaurant.repository.js";
import {
  generateConfirmationId,
  hashConfirmationId,
} from "./confirmation-token.js";
import {
  buildAddressSnapshot,
  type OrderRepository,
} from "./order.repository.js";
import type {
  CancelOrderInput,
  PreviewOrderInput,
} from "./order.schemas.js";
import type {
  CartSnapshot,
  ListOrdersFilter,
  OrderPreviewResponse,
  OrderRecord,
  PricingSnapshot,
} from "./order.types.js";
import type { DeliverySimulatorService } from "./services/delivery-simulator.service.js";
import type { OrderLifecycleService } from "./services/order-lifecycle.service.js";

export interface OrderAuditEvent {
  action:
    | "order.preview_created"
    | "order.high_value_approved"
    | "order.placed"
    | "order.cancelled";
  userId: string;
  orderId?: string;
  orderNumber?: string;
  metadata?: Record<string, unknown>;
}

export type OrderAuditLogger = (event: OrderAuditEvent) => void;

export interface OrderServiceConfig {
  confirmationTtlSeconds: number;
  delivery: DeliveryEtaConfig;
}

function serializeOrder(order: OrderRecord) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    restaurant: order.restaurant,
    deliveryAddress: order.deliveryAddressSnapshot,
    items: order.items.map((item) => ({
      id: item.id,
      dishId: item.dishId,
      dishName: item.dishNameSnapshot,
      quantity: item.quantity,
      unitPrice: item.unitPriceSnapshot,
      itemSubtotal: item.itemSubtotal,
    })),
    pricing: {
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      platformFee: order.platformFee,
      tax: order.tax,
      discount: order.discount,
      total: order.total,
      currency: order.currency,
    },
    specialInstructions: order.specialInstructions,
    estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
    placedAt: order.placedAt.toISOString(),
    acceptedAt: order.acceptedAt ? order.acceptedAt.toISOString() : null,
    preparingAt: order.preparingAt ? order.preparingAt.toISOString() : null,
    outForDeliveryAt: order.outForDeliveryAt
      ? order.outForDeliveryAt.toISOString()
      : null,
    deliveredAt: order.deliveredAt ? order.deliveredAt.toISOString() : null,
    cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    cancellation: order.cancellation
      ? {
          reason: order.cancellation.reason,
          cancelledAt: order.cancellation.cancelledAt.toISOString(),
        }
      : null,
    statusHistory: order.statusHistory.map((h) => ({
      previousStatus: h.previousStatus,
      newStatus: h.newStatus,
      description: h.description,
      metadata: h.metadata,
      createdAt: h.createdAt.toISOString(),
    })),
    updatedAt: order.updatedAt.toISOString(),
  };
}

export type OrderLifecycleEventHook = (event: {
  orderId: string;
  userId: string;
  orderNumber: string;
  restaurantName: string;
  status: OrderStatus;
  occurredAt: Date;
}) => Promise<void> | void;

const FORWARD_STAGES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export class OrderService {
  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly cartRepository: CartRepository,
    private readonly restaurantRepository: RestaurantRepository,
    private readonly addressesRepository: AddressesRepository,
    private readonly profileRepository: ProfileRepository,
    private readonly foodSafetyService: FoodSafetyService,
    private readonly pricingService: PricingService,
    private readonly lifecycleService: OrderLifecycleService,
    private readonly simulatorService: DeliverySimulatorService,
    private readonly config: OrderServiceConfig,
    private readonly auditLogger?: OrderAuditLogger,
    private readonly onLifecycleEvent?: OrderLifecycleEventHook,
  ) {}

  async previewOrder(
    userId: string,
    input: PreviewOrderInput,
    now = new Date(),
  ): Promise<OrderPreviewResponse> {
    const cart = await this.cartRepository.getActiveCartByUserId(userId);
    if (!cart || cart.items.length === 0) {
      throw new UnprocessableEntityError(
        "Your cart is empty. Add items before previewing an order.",
        "ORDER_CART_EMPTY",
      );
    }

    const restaurant = await this.restaurantRepository.findById(
      cart.restaurantId,
    );
    if (!restaurant || !restaurant.isOpen) {
      throw new UnprocessableEntityError(
        "Restaurant is currently closed and cannot accept orders.",
        "ORDER_RESTAURANT_CLOSED",
        { restaurantId: cart.restaurantId },
      );
    }

    const address = await this.addressesRepository.findByIdAndUserId(
      input.addressId,
      userId,
    );
    if (!address) {
      throw new NotFoundError("Delivery address not found");
    }

    const profile = await this.profileRepository.findByUserId(userId);
    if (!profile) {
      throw new UnprocessableEntityError(
        "Your dietary profile is missing. Configure your profile before ordering.",
        "PROFILE_MISSING",
      );
    }

    // Revalidate every cart item against live dish records, prices, and safety profile.
    const liveItems: Array<{
      cartItemId: string;
      dishId: string;
      dishName: string;
      quantity: number;
      unitPrice: string;
      prepMinutes: number;
    }> = [];

    for (const item of cart.items) {
      const dish = await this.cartRepository.findDishForCart(item.dishId);
      if (!dish) {
        throw new NotFoundError(`Dish "${item.dishId}" is no longer available`);
      }
      if (!dish.restaurant.isOpen) {
        throw new UnprocessableEntityError(
          "Restaurant is currently closed and cannot accept orders.",
          "ORDER_RESTAURANT_CLOSED",
          { restaurantId: dish.restaurantId },
        );
      }

      const safety = this.foodSafetyService.evaluateDishSafety(
        {
          id: dish.id,
          name: dish.name,
          vegType: dish.vegType,
          jainFriendly: dish.jainFriendly,
          allergens: dish.allergens,
        },
        {
          diet: profile.diet,
          allergens: profile.allergens,
        },
      );
      if (!safety.safe) {
        const first = safety.violations[0];
        const code =
          first?.code === "DISH_ALLERGEN_RESTRICTION"
            ? "ORDER_ALLERGEN_RESTRICTION"
            : first?.code === "DISH_DIET_RESTRICTION"
              ? "ORDER_DIET_RESTRICTION"
              : "MISSING_SAFETY_METADATA";
        throw new UnprocessableEntityError(
          first?.message ?? "Order contains an item violating dietary restrictions.",
          code,
          { violations: safety.violations },
        );
      }

      liveItems.push({
        cartItemId: item.id,
        dishId: dish.id,
        dishName: dish.name,
        quantity: item.quantity,
        unitPrice: dish.price,
        prepMinutes: dish.prepMinutes,
      });
    }

    const orderPricing = this.pricingService.calculateOrderPricing(
      liveItems.map((i) => ({
        id: i.cartItemId,
        dishId: i.dishId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
    );
    const pricedById = new Map(orderPricing.items.map((p) => [p.id, p]));

    const cartSnapshot: CartSnapshot = {
      cartId: cart.id,
      restaurantId: restaurant.id,
      items: liveItems
        .map((i) => ({
          dishId: i.dishId,
          dishName: i.dishName,
          quantity: i.quantity,
          unitPrice: pricedById.get(i.cartItemId)?.unitPrice ?? i.unitPrice,
          itemSubtotal: pricedById.get(i.cartItemId)?.subtotal ?? "0.00",
        }))
        .sort((a, b) => a.dishId.localeCompare(b.dishId)),
    };

    const pricingSnapshot: PricingSnapshot = {
      subtotal: orderPricing.subtotal,
      deliveryFee: orderPricing.deliveryFee,
      platformFee: orderPricing.platformFee,
      tax: orderPricing.tax,
      discount: orderPricing.discount,
      total: orderPricing.total,
      currency: orderPricing.currency,
      itemCount: orderPricing.itemCount,
      highValueThreshold: orderPricing.highValueThreshold,
      requiresHighValueApproval: orderPricing.requiresHighValueApproval,
    };

    const addressSnapshot = buildAddressSnapshot(address);

    const maxPrepMinutes = Math.max(...liveItems.map((i) => i.prepMinutes));
    const etaDetails = estimateDeliveryEta({
      restaurantCoords: {
        latitude: Number(restaurant.latitude),
        longitude: Number(restaurant.longitude),
      },
      deliveryCoords:
        address.latitude !== null && address.longitude !== null
          ? { latitude: address.latitude, longitude: address.longitude }
          : null,
      prepMinutes: maxPrepMinutes,
      config: this.config.delivery,
    });

    const rawConfirmationId = generateConfirmationId();
    const confirmationIdHash = hashConfirmationId(rawConfirmationId);
    const expiresAt = new Date(
      now.getTime() + this.config.confirmationTtlSeconds * 1000,
    );

    await this.orderRepository.createConfirmation({
      confirmationIdHash,
      userId,
      cartId: cart.id,
      restaurantId: restaurant.id,
      deliveryAddressId: address.id,
      pricingSnapshot,
      cartSnapshot,
      addressSnapshot,
      specialInstructions: input.specialInstructions ?? null,
      estimatedDeliveryMinutes: etaDetails?.estimatedDeliveryMinutes ?? null,
      requiresHighValueApproval: orderPricing.requiresHighValueApproval,
      expiresAt,
    });

    // Audit log intentionally omits rawConfirmationId!
    this.auditLogger?.({
      action: "order.preview_created",
      userId,
      metadata: {
        restaurantId: restaurant.id,
        total: orderPricing.total,
        requiresHighValueApproval: orderPricing.requiresHighValueApproval,
        expiresAt: expiresAt.toISOString(),
      },
    });

    return {
      confirmationId: rawConfirmationId,
      expiresAt: expiresAt.toISOString(),
      requiresHighValueApproval: orderPricing.requiresHighValueApproval,
      highValueThreshold: orderPricing.highValueThreshold,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        cuisine: restaurant.cuisine,
        isOpen: restaurant.isOpen,
      },
      deliveryAddress: addressSnapshot,
      items: cartSnapshot.items,
      pricing: {
        subtotal: orderPricing.subtotal,
        deliveryFee: orderPricing.deliveryFee,
        platformFee: orderPricing.platformFee,
        tax: orderPricing.tax,
        discount: orderPricing.discount,
        total: orderPricing.total,
        currency: orderPricing.currency,
      },
      estimatedDeliveryMinutes: etaDetails?.estimatedDeliveryMinutes ?? null,
      etaDetails,
      specialInstructions: input.specialInstructions ?? null,
    };
  }

  async approveHighValueOrder(
    userId: string,
    rawConfirmationId: string,
    now = new Date(),
  ): Promise<{ approved: true; approvedAt: string; expiresAt: string; total: string }> {
    const confirmationIdHash = hashConfirmationId(rawConfirmationId);
    const updated = await this.orderRepository.approveHighValueConfirmation({
      confirmationIdHash,
      userId,
      now,
    });

    this.auditLogger?.({
      action: "order.high_value_approved",
      userId,
      metadata: {
        total: updated.pricingSnapshot.total,
        expiresAt: updated.expiresAt.toISOString(),
      },
    });

    return {
      approved: true,
      approvedAt: (updated.highValueApprovedAt ?? now).toISOString(),
      expiresAt: updated.expiresAt.toISOString(),
      total: updated.pricingSnapshot.total,
    };
  }

  async placeOrder(
    userId: string,
    rawConfirmationId: string,
    now = new Date(),
  ) {
    const confirmationIdHash = hashConfirmationId(rawConfirmationId);
    const order = await this.orderRepository.placeOrderFromConfirmationAtomic({
      confirmationIdHash,
      userId,
      now,
      simulatorInitialTransitionAt:
        this.simulatorService.getInitialNextTransitionAt(now),
      foodSafetyService: this.foodSafetyService,
      pricingService: this.pricingService,
    });

    this.auditLogger?.({
      action: "order.placed",
      userId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      metadata: {
        restaurantId: order.restaurantId,
        total: order.total,
      },
    });

    if (this.onLifecycleEvent) {
      await this.onLifecycleEvent({
        orderId: order.id,
        userId,
        orderNumber: order.orderNumber,
        restaurantName: order.restaurant.name,
        status: order.status,
        occurredAt: order.placedAt,
      });
    }

    return serializeOrder(order);
  }

  async listOrders(
    userId: string,
    filter: ListOrdersFilter,
  ): Promise<{ orders: ReturnType<typeof serializeOrder>[]; meta: PaginationMeta }> {
    const { items, total } = await this.orderRepository.listOrdersByUser(
      userId,
      filter,
    );
    return {
      orders: items.map(serializeOrder),
      meta: buildPaginationMeta(filter.page, filter.limit, total),
    };
  }

  async getOrder(userId: string, orderId: string) {
    const order = await this.orderRepository.findOrderByIdForUser(
      orderId,
      userId,
    );
    if (!order) {
      throw new NotFoundError("Order not found");
    }
    return serializeOrder(order);
  }

  async trackOrder(userId: string, orderId: string) {
    const order = await this.orderRepository.findOrderByIdForUser(
      orderId,
      userId,
    );
    if (!order) {
      throw new NotFoundError("Order not found");
    }

    const stageTimestamps: Record<(typeof FORWARD_STAGES)[number], Date | null> = {
      PLACED: order.placedAt,
      ACCEPTED: order.acceptedAt,
      PREPARING: order.preparingAt,
      OUT_FOR_DELIVERY: order.outForDeliveryAt,
      DELIVERED: order.deliveredAt,
    };

    const currentIdx = FORWARD_STAGES.indexOf(
      order.status as (typeof FORWARD_STAGES)[number],
    );
    const isCancelled = order.status === "CANCELLED";

    const timeline = FORWARD_STAGES.map((stage, idx) => {
      const ts = stageTimestamps[stage];
      const completed = !isCancelled && (ts !== null || (currentIdx !== -1 && idx <= currentIdx));
      return {
        status: stage,
        timestamp: ts ? ts.toISOString() : null,
        completed,
        current: !isCancelled && order.status === stage,
        description: this.lifecycleService.getTransitionDescription(stage),
      };
    });

    const estimatedDeliveryAt =
      !isCancelled &&
      order.status !== "DELIVERED" &&
      order.estimatedDeliveryMinutes !== null
        ? new Date(
            order.placedAt.getTime() + order.estimatedDeliveryMinutes * 60_000,
          ).toISOString()
        : null;

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      restaurant: order.restaurant,
      items: order.items.map((item) => ({
        id: item.id,
        dishId: item.dishId,
        dishName: item.dishNameSnapshot,
        quantity: item.quantity,
        unitPrice: item.unitPriceSnapshot,
        itemSubtotal: item.itemSubtotal,
      })),
      pricing: {
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        platformFee: order.platformFee,
        tax: order.tax,
        discount: order.discount,
        total: order.total,
        currency: order.currency,
      },
      total: order.total,
      currency: order.currency,
      deliveryAddress: order.deliveryAddressSnapshot,
      placedAt: order.placedAt.toISOString(),
      estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
      estimatedDeliveryAt,
      isSimulated: true,
      canCancel: order.status === "PLACED",
      timeline,
      cancellation: order.cancellation
        ? {
            reason: order.cancellation.reason,
            cancelledAt: order.cancellation.cancelledAt.toISOString(),
          }
        : null,
      statusHistory: order.statusHistory.map((h) => ({
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        description: h.description,
        metadata: h.metadata,
        createdAt: h.createdAt.toISOString(),
      })),
      lastUpdatedAt: order.updatedAt.toISOString(),
    };
  }

  async cancelOrder(
    userId: string,
    orderId: string,
    input: CancelOrderInput,
    now = new Date(),
  ) {
    const order = await this.orderRepository.cancelOrderAtomic({
      orderId,
      userId,
      reason: input.reason,
      now,
      lifecycleService: this.lifecycleService,
    });

    this.auditLogger?.({
      action: "order.cancelled",
      userId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      metadata: { reason: input.reason },
    });

    if (this.onLifecycleEvent) {
      await this.onLifecycleEvent({
        orderId: order.id,
        userId,
        orderNumber: order.orderNumber,
        restaurantName: order.restaurant.name,
        status: order.status,
        occurredAt: order.cancelledAt ?? now,
      });
    }

    return serializeOrder(order);
  }
}
