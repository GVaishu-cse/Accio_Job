import {
  NotFoundError,
  UnprocessableEntityError,
} from "../../shared/errors/app-error.js";
import type { FoodSafetyService } from "../food-safety/food-safety.service.js";
import type { PricingService } from "../pricing/pricing.service.js";
import type { ProfileRepository } from "../profile/profile.repository.js";
import type { CartDishLookup, CartRepository } from "./cart.repository.js";
import type {
  AddCartItemInput,
  ReplaceCartRestaurantInput,
  UpdateCartItemInput,
} from "./cart.schemas.js";
import type { CartRecord, CartView } from "./cart.types.js";

export interface CartAuditEvent {
  action:
    | "cart.item_added"
    | "cart.item_updated"
    | "cart.item_removed"
    | "cart.cleared"
    | "cart.restaurant_replaced";
  userId: string;
  cartId?: string | null;
  dishId?: string;
  quantity?: number;
  metadata?: Record<string, unknown>;
}

export type CartAuditLogger = (event: CartAuditEvent) => void;

const EMPTY_CART_VIEW: CartView = {
  id: null,
  status: "EMPTY",
  restaurant: null,
  items: [],
  subtotal: "0.00",
  itemCount: 0,
  updatedAt: null,
};

export class CartService {
  constructor(
    private readonly cartRepository: CartRepository,
    private readonly profileRepository: ProfileRepository,
    private readonly foodSafetyService: FoodSafetyService,
    private readonly pricingService: PricingService,
    private readonly auditLogger?: CartAuditLogger,
  ) {}

  private toCartView(cart: CartRecord | null): CartView {
    if (!cart || cart.items.length === 0) {
      return { ...EMPTY_CART_VIEW, items: [] };
    }

    const pricing = this.pricingService.calculateCartPricing(
      cart.items.map((item) => ({
        id: item.id,
        dishId: item.dishId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    );

    const priceById = new Map(pricing.items.map((p) => [p.id, p]));

    return {
      id: cart.id,
      status: cart.status,
      restaurant: cart.restaurant,
      items: cart.items.map((item) => {
        const priced = priceById.get(item.id);
        return {
          id: item.id,
          dishId: item.dishId,
          quantity: item.quantity,
          unitPrice: priced?.unitPrice ?? item.unitPrice,
          subtotal: priced?.subtotal ?? "0.00",
          dish: item.dish,
        };
      }),
      subtotal: pricing.subtotal,
      itemCount: pricing.itemCount,
      updatedAt: cart.updatedAt.toISOString(),
    };
  }

  private async verifyDishEligibleForUser(
    userId: string,
    dishId: string,
  ): Promise<CartDishLookup> {
    const profile = await this.profileRepository.findByUserId(userId);
    if (!profile) {
      throw new UnprocessableEntityError(
        "Your dietary profile is missing. Configure your profile before adding items to the cart.",
        "PROFILE_MISSING",
      );
    }

    const dish = await this.cartRepository.findDishForCart(dishId);
    if (!dish) {
      throw new NotFoundError(`Dish "${dishId}" not found`);
    }

    if (!dish.restaurant.isOpen) {
      throw new UnprocessableEntityError(
        `Restaurant "${dish.restaurant.name}" is currently closed and cannot accept orders.`,
        "RESTAURANT_CLOSED",
        { restaurantId: dish.restaurant.id, isOpen: false },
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
      const primary = safety.violations[0];
      throw new UnprocessableEntityError(
        primary?.message ?? "This dish violates your dietary safety preferences.",
        primary?.code ?? "DISH_SAFETY_VIOLATION",
        {
          violations: safety.violations,
        },
      );
    }

    return dish;
  }

  async getCart(userId: string): Promise<CartView> {
    const cart = await this.cartRepository.getActiveCartByUserId(userId);
    return this.toCartView(cart);
  }

  async addItem(
    userId: string,
    input: AddCartItemInput,
  ): Promise<{ cart: CartView; createdNewCart: boolean }> {
    const dish = await this.verifyDishEligibleForUser(userId, input.dishId);

    const result = await this.cartRepository.addItemTransactional({
      userId,
      dish,
      quantity: input.quantity,
    });

    this.auditLogger?.({
      action: "cart.item_added",
      userId,
      cartId: result.cart.id,
      dishId: dish.id,
      quantity: input.quantity,
      metadata: {
        restaurantId: dish.restaurantId,
        unitPrice: dish.price,
      },
    });

    return {
      cart: this.toCartView(result.cart),
      createdNewCart: result.createdNewCart,
    };
  }

  async updateItemQuantity(
    userId: string,
    itemId: string,
    input: UpdateCartItemInput,
  ): Promise<CartView> {
    const owned = await this.cartRepository.findCartItemOwnedByUser(
      itemId,
      userId,
    );
    if (!owned) {
      throw new NotFoundError("Cart item not found");
    }

    // Re-verify availability and safety preferences against latest DB state.
    const dish = await this.verifyDishEligibleForUser(userId, owned.item.dishId);

    const updated = await this.cartRepository.updateItemQuantityOwned({
      itemId,
      userId,
      quantity: input.quantity,
      latestUnitPrice: dish.price,
    });
    if (!updated) {
      throw new NotFoundError("Cart item not found");
    }

    this.auditLogger?.({
      action: "cart.item_updated",
      userId,
      cartId: updated.id,
      dishId: dish.id,
      quantity: input.quantity,
      metadata: { itemId },
    });

    return this.toCartView(updated);
  }

  async removeItem(userId: string, itemId: string): Promise<CartView> {
    const result = await this.cartRepository.removeItemOwned(itemId, userId);
    if (result === null) {
      throw new NotFoundError("Cart item not found");
    }

    this.auditLogger?.({
      action: "cart.item_removed",
      userId,
      cartId: result === "empty" ? null : result.id,
      metadata: { itemId },
    });

    return this.toCartView(result === "empty" ? null : result);
  }

  async clearCart(userId: string): Promise<{ cleared: boolean; cart: CartView }> {
    const cleared = await this.cartRepository.clearActiveCart(userId);
    this.auditLogger?.({
      action: "cart.cleared",
      userId,
      metadata: { cleared },
    });
    return {
      cleared,
      cart: { ...EMPTY_CART_VIEW, items: [] },
    };
  }

  async replaceRestaurant(
    userId: string,
    input: ReplaceCartRestaurantInput,
  ): Promise<{
    cart: CartView;
    replaced: boolean;
    previousRestaurantId: string | null;
    removedItemsCount: number;
  }> {
    const dish = await this.verifyDishEligibleForUser(userId, input.dishId);

    const result = await this.cartRepository.replaceRestaurantTransactional({
      userId,
      dish,
      quantity: input.quantity,
    });

    this.auditLogger?.({
      action: "cart.restaurant_replaced",
      userId,
      cartId: result.cart.id,
      dishId: dish.id,
      quantity: input.quantity,
      metadata: {
        previousRestaurantId: result.previousRestaurantId,
        newRestaurantId: dish.restaurantId,
        removedItemsCount: result.removedItemsCount,
      },
    });

    return {
      cart: this.toCartView(result.cart),
      replaced: result.previousRestaurantId !== null,
      previousRestaurantId: result.previousRestaurantId,
      removedItemsCount: result.removedItemsCount,
    };
  }
}
