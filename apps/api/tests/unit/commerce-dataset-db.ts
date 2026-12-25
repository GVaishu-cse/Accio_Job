import { randomUUID } from "node:crypto";
import {
  CartStatus,
  getDatasetPaths,
  processDataset,
  type NormalizedDish,
  type NormalizedRestaurant,
} from "@twiggy-genie/database";
import { ConflictError } from "../../src/shared/errors/app-error.js";
import type {
  CartDishLookup,
  CartRepository,
} from "../../src/modules/cart/cart.repository.js";
import type { CartItemRecord, CartRecord } from "../../src/modules/cart/cart.types.js";
import type { MenuRepository } from "../../src/modules/menus/menu.repository.js";
import type {
  DishEntity,
  DishWithRestaurant,
  GlobalDishSearchFilter,
  MenuFilter,
} from "../../src/modules/menus/menu.types.js";
import type { RestaurantRepository } from "../../src/modules/restaurants/restaurant.repository.js";
import type {
  ListRestaurantsFilter,
  RestaurantEntity,
  RestaurantMenuSummary,
} from "../../src/modules/restaurants/restaurant.types.js";
import {
  decimalToPaise,
  paiseToDecimalString,
} from "../../src/modules/pricing/pricing.service.js";

/**
 * Loads the REAL official Phase 1 dataset (120 restaurants, 3,000 dishes)
 * into faithful repository doubles for deterministic HTTP + concurrency unit tests.
 */
export class DatasetCommerceDatabase {
  public readonly restaurants: Map<string, NormalizedRestaurant>;
  public readonly dishes: Map<string, NormalizedDish>;
  public readonly carts = new Map<string, CartRecord>();
  public readonly cartItems = new Map<string, CartItemRecord>();
  // Tracks active cart uniqueness invariant just like MySQL UNIQUE(active_user_id).
  public readonly activeCartByUser = new Map<string, string>();
  private readonly userLocks = new Map<string, Promise<void>>();

  constructor() {
    const { originalDir } = getDatasetPaths();
    const bundle = processDataset(originalDir, "v1.0.0");
    this.restaurants = new Map(bundle.restaurants.map((r) => [r.id, r]));
    this.dishes = new Map(bundle.dishes.map((d) => [d.id, d]));
  }

  private async withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.userLocks.get(userId) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.userLocks.set(userId, prev.then(() => next));
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private toRestaurantEntity(r: NormalizedRestaurant): RestaurantEntity {
    return {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description,
      latitude: r.latitude.toFixed(7),
      longitude: r.longitude.toFixed(7),
      rating: r.rating.toFixed(2),
      openHours: { ...r.open_hours },
      isOpen: r.is_open,
      priceBand: r.price_band,
    };
  }

  private toDishEntity(d: NormalizedDish): DishEntity {
    return {
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level,
      allergens: [...d.allergens],
      price: d.price.toFixed(2),
      prepMinutes: d.prep_minutes,
      rating: d.rating.toFixed(2),
    };
  }

  private toDishWithRestaurant(d: NormalizedDish): DishWithRestaurant {
    const r = this.restaurants.get(d.restaurant_id);
    if (!r) throw new Error(`Missing restaurant ${d.restaurant_id}`);
    return {
      ...this.toDishEntity(d),
      restaurant: {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        isOpen: r.is_open,
        rating: r.rating.toFixed(2),
      },
    };
  }

  private cloneCart(cart: CartRecord): CartRecord {
    const items = [...this.cartItems.values()]
      .filter((i) => i.cartId === cart.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((i) => ({ ...i, dish: { ...i.dish, allergens: [...i.dish.allergens] } }));
    return {
      ...cart,
      restaurant: { ...cart.restaurant },
      items,
    };
  }

  createRestaurantRepository(): RestaurantRepository {
    return {
      list: async (filter: ListRestaurantsFilter) => {
        let rows = [...this.restaurants.values()];
        if (filter.city) rows = rows.filter((r) => r.city === filter.city);
        if (filter.cuisine) {
          const q = filter.cuisine.toLowerCase();
          rows = rows.filter((r) => r.cuisine.toLowerCase().includes(q));
        }
        if (filter.search) {
          const q = filter.search.toLowerCase();
          rows = rows.filter(
            (r) =>
              r.name.toLowerCase().includes(q) ||
              r.cuisine.toLowerCase().includes(q) ||
              r.city.toLowerCase().includes(q),
          );
        }
        if (filter.minRating !== undefined) {
          rows = rows.filter((r) => r.rating >= filter.minRating!);
        }
        if (filter.maxPriceBand !== undefined) {
          rows = rows.filter((r) => r.price_band <= filter.maxPriceBand!);
        }
        if (filter.isOpen !== undefined) {
          rows = rows.filter((r) => r.is_open === filter.isOpen);
        }

        const dir = filter.sortOrder === "asc" ? 1 : -1;
        rows.sort((a, b) => {
          let cmp = 0;
          if (filter.sortBy === "name") cmp = a.name.localeCompare(b.name);
          else if (filter.sortBy === "city") cmp = a.city.localeCompare(b.city);
          else if (filter.sortBy === "priceBand") cmp = a.price_band - b.price_band;
          else cmp = a.rating - b.rating;
          return cmp !== 0 ? cmp * dir : a.id.localeCompare(b.id);
        });

        const total = rows.length;
        const start = (filter.page - 1) * filter.limit;
        const items = rows
          .slice(start, start + filter.limit)
          .map((r) => this.toRestaurantEntity(r));
        return { items, total };
      },
      findById: async (id: string) => {
        const r = this.restaurants.get(id);
        return r ? this.toRestaurantEntity(r) : null;
      },
      getMenuSummary: async (restaurantId: string): Promise<RestaurantMenuSummary> => {
        const menu = [...this.dishes.values()].filter(
          (d) => d.restaurant_id === restaurantId,
        );
        let minP: bigint | null = null;
        let maxP: bigint | null = null;
        let vegCount = 0;
        let eggCount = 0;
        let nonvegCount = 0;
        let jainFriendlyCount = 0;

        for (const d of menu) {
          if (d.veg_type === "veg") vegCount += 1;
          else if (d.veg_type === "egg") eggCount += 1;
          else nonvegCount += 1;
          if (d.jain_friendly) jainFriendlyCount += 1;
          const p = decimalToPaise(d.price);
          if (minP === null || p < minP) minP = p;
          if (maxP === null || p > maxP) maxP = p;
        }

        return {
          totalDishes: menu.length,
          vegCount,
          eggCount,
          nonvegCount,
          jainFriendlyCount,
          minPrice: minP !== null ? paiseToDecimalString(minP) : null,
          maxPrice: maxP !== null ? paiseToDecimalString(maxP) : null,
        };
      },
    };
  }

  private applyDishFilters(rows: NormalizedDish[], filter: MenuFilter): NormalizedDish[] {
    let filtered = rows;
    if (filter.vegType !== undefined) {
      filtered = filtered.filter((d) => d.veg_type === filter.vegType);
    }
    if (filter.jainFriendly !== undefined) {
      filtered = filtered.filter((d) => d.jain_friendly === filter.jainFriendly);
    }
    if (filter.minPrice !== undefined) {
      filtered = filtered.filter((d) => d.price >= filter.minPrice!);
    }
    if (filter.maxPrice !== undefined) {
      filtered = filtered.filter((d) => d.price <= filter.maxPrice!);
    }
    if (filter.spiceLevel !== undefined) {
      filtered = filtered.filter((d) => d.spice_level === filter.spiceLevel);
    } else if (filter.maxSpiceLevel !== undefined) {
      filtered = filtered.filter((d) => d.spice_level <= filter.maxSpiceLevel!);
    }
    if (filter.search) {
      const q = filter.search.toLowerCase();
      filtered = filtered.filter((d) => d.name.toLowerCase().includes(q));
    }
    if (filter.excludeAllergens.length > 0) {
      const excluded = new Set(filter.excludeAllergens);
      filtered = filtered.filter(
        (d) => !d.allergens.some((a) => excluded.has(a.toLowerCase().trim())),
      );
    }
    const dir = filter.sortOrder === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      let cmp = 0;
      if (filter.sortBy === "price") cmp = a.price - b.price;
      else if (filter.sortBy === "rating") cmp = a.rating - b.rating;
      else if (filter.sortBy === "prepMinutes") cmp = a.prep_minutes - b.prep_minutes;
      else if (filter.sortBy === "spiceLevel") cmp = a.spice_level - b.spice_level;
      else cmp = a.name.localeCompare(b.name);
      return cmp !== 0 ? cmp * dir : a.id.localeCompare(b.id);
    });
    return filtered;
  }

  createMenuRepository(): MenuRepository {
    return {
      getRestaurantMenu: async (restaurantId: string, filter: MenuFilter) => {
        const base = [...this.dishes.values()].filter(
          (d) => d.restaurant_id === restaurantId,
        );
        const filtered = this.applyDishFilters(base, filter);
        const start = (filter.page - 1) * filter.limit;
        return {
          items: filtered
            .slice(start, start + filter.limit)
            .map((d) => this.toDishEntity(d)),
          total: filtered.length,
        };
      },
      findDishById: async (id: string) => {
        const d = this.dishes.get(id);
        return d ? this.toDishWithRestaurant(d) : null;
      },
      searchDishes: async (filter: GlobalDishSearchFilter) => {
        let base = [...this.dishes.values()];
        if (filter.city) {
          base = base.filter(
            (d) => this.restaurants.get(d.restaurant_id)?.city === filter.city,
          );
        }
        if (filter.onlyOpen !== undefined) {
          base = base.filter(
            (d) => this.restaurants.get(d.restaurant_id)?.is_open === filter.onlyOpen,
          );
        }
        const filtered = this.applyDishFilters(base, filter);
        const start = (filter.page - 1) * filter.limit;
        return {
          items: filtered
            .slice(start, start + filter.limit)
            .map((d) => this.toDishWithRestaurant(d)),
          total: filtered.length,
        };
      },
    };
  }

  createCartRepository(): CartRepository {
    return {
      getActiveCartByUserId: async (userId: string) => {
        const cartId = this.activeCartByUser.get(userId);
        if (!cartId) return null;
        const cart = this.carts.get(cartId);
        return cart ? this.cloneCart(cart) : null;
      },
      findDishForCart: async (dishId: string): Promise<CartDishLookup | null> => {
        const d = this.dishes.get(dishId);
        if (!d) return null;
        const r = this.restaurants.get(d.restaurant_id);
        if (!r) return null;
        return {
          id: d.id,
          restaurantId: d.restaurant_id,
          name: d.name,
          vegType: d.veg_type,
          jainFriendly: d.jain_friendly,
          spiceLevel: d.spice_level,
          allergens: [...d.allergens],
          price: d.price.toFixed(2),
          prepMinutes: d.prep_minutes,
          rating: d.rating.toFixed(2),
          restaurant: {
            id: r.id,
            name: r.name,
            city: r.city,
            cuisine: r.cuisine,
            isOpen: r.is_open,
          },
        };
      },
      findCartItemOwnedByUser: async (itemId: string, userId: string) => {
        const activeId = this.activeCartByUser.get(userId);
        if (!activeId) return null;
        const item = this.cartItems.get(itemId);
        if (!item || item.cartId !== activeId) return null;
        const cart = this.carts.get(activeId);
        if (!cart) return null;
        return { item: { ...item }, cart: this.cloneCart(cart) };
      },
      addItemTransactional: async ({ userId, dish, quantity }) => {
        return this.withUserLock(userId, async () => {
          const now = new Date();
          let cartId = this.activeCartByUser.get(userId);
          let createdNewCart = false;

          if (!cartId) {
            cartId = randomUUID();
            const cart: CartRecord = {
              id: cartId,
              userId,
              restaurantId: dish.restaurantId,
              status: CartStatus.ACTIVE,
              restaurant: { ...dish.restaurant },
              items: [],
              createdAt: now,
              updatedAt: now,
            };
            this.carts.set(cartId, cart);
            this.activeCartByUser.set(userId, cartId);
            createdNewCart = true;
          }

          const cart = this.carts.get(cartId)!;
          if (cart.restaurantId !== dish.restaurantId) {
            const currentItemCount = [...this.cartItems.values()]
              .filter((i) => i.cartId === cart.id)
              .reduce((sum, i) => sum + i.quantity, 0);
            throw new ConflictError(
              "Your cart currently contains items from another restaurant. Clear the cart or explicitly replace the restaurant first.",
              "CART_RESTAURANT_CONFLICT",
              {
                currentRestaurantId: cart.restaurantId,
                requestedRestaurantId: dish.restaurantId,
                currentItemCount,
                replaceEndpoint: "POST /api/cart/replace-restaurant",
              },
            );
          }

          const existing = [...this.cartItems.values()].find(
            (i) => i.cartId === cart.id && i.dishId === dish.id,
          );
          let itemId: string;
          if (existing) {
            const nextQty = existing.quantity + quantity;
            if (nextQty > 99) {
              throw new ConflictError(
                "Combined item quantity cannot exceed 99.",
                "CART_ITEM_QUANTITY_LIMIT",
              );
            }
            existing.quantity = nextQty;
            existing.unitPrice = dish.price;
            existing.updatedAt = now;
            itemId = existing.id;
          } else {
            itemId = randomUUID();
            this.cartItems.set(itemId, {
              id: itemId,
              cartId: cart.id,
              dishId: dish.id,
              quantity,
              unitPrice: dish.price,
              dish: {
                id: dish.id,
                name: dish.name,
                vegType: dish.vegType,
                jainFriendly: dish.jainFriendly,
                spiceLevel: dish.spiceLevel,
                allergens: Array.isArray(dish.allergens)
                  ? (dish.allergens as string[])
                  : [],
                prepMinutes: dish.prepMinutes,
                rating: dish.rating,
              },
              createdAt: now,
              updatedAt: now,
            });
          }

          cart.updatedAt = now;
          return { cart: this.cloneCart(cart), itemId, createdNewCart };
        });
      },
      updateItemQuantityOwned: async ({
        itemId,
        userId,
        quantity,
        latestUnitPrice,
      }) => {
        return this.withUserLock(userId, async () => {
          const activeId = this.activeCartByUser.get(userId);
          if (!activeId) return null;
          const item = this.cartItems.get(itemId);
          if (!item || item.cartId !== activeId) return null;
          const now = new Date();
          item.quantity = quantity;
          item.unitPrice = latestUnitPrice;
          item.updatedAt = now;
          const cart = this.carts.get(activeId)!;
          cart.updatedAt = now;
          return this.cloneCart(cart);
        });
      },
      removeItemOwned: async (itemId: string, userId: string) => {
        return this.withUserLock(userId, async () => {
          const activeId = this.activeCartByUser.get(userId);
          if (!activeId) return null;
          const item = this.cartItems.get(itemId);
          if (!item || item.cartId !== activeId) return null;
          this.cartItems.delete(itemId);
          const remaining = [...this.cartItems.values()].filter(
            (i) => i.cartId === activeId,
          );
          const cart = this.carts.get(activeId)!;
          if (remaining.length === 0) {
            cart.status = CartStatus.ABANDONED;
            this.activeCartByUser.delete(userId);
            return "empty";
          }
          cart.updatedAt = new Date();
          return this.cloneCart(cart);
        });
      },
      clearActiveCart: async (userId: string) => {
        return this.withUserLock(userId, async () => {
          const activeId = this.activeCartByUser.get(userId);
          if (!activeId) return false;
          for (const [id, item] of this.cartItems.entries()) {
            if (item.cartId === activeId) this.cartItems.delete(id);
          }
          const cart = this.carts.get(activeId)!;
          cart.status = CartStatus.ABANDONED;
          this.activeCartByUser.delete(userId);
          return true;
        });
      },
      replaceRestaurantTransactional: async ({ userId, dish, quantity }) => {
        return this.withUserLock(userId, async () => {
          const now = new Date();
          let removedItemsCount = 0;
          let previousRestaurantId: string | null = null;

          const existingId = this.activeCartByUser.get(userId);
          if (existingId) {
            const existingCart = this.carts.get(existingId)!;
            previousRestaurantId = existingCart.restaurantId;
            for (const [id, item] of this.cartItems.entries()) {
              if (item.cartId === existingId) {
                removedItemsCount += item.quantity;
                this.cartItems.delete(id);
              }
            }
            existingCart.status = CartStatus.ABANDONED;
            this.activeCartByUser.delete(userId);
          }

          const newCartId = randomUUID();
          const newCart: CartRecord = {
            id: newCartId,
            userId,
            restaurantId: dish.restaurantId,
            status: CartStatus.ACTIVE,
            restaurant: { ...dish.restaurant },
            items: [],
            createdAt: now,
            updatedAt: now,
          };
          this.carts.set(newCartId, newCart);
          this.activeCartByUser.set(userId, newCartId);

          const itemId = randomUUID();
          this.cartItems.set(itemId, {
            id: itemId,
            cartId: newCartId,
            dishId: dish.id,
            quantity,
            unitPrice: dish.price,
            dish: {
              id: dish.id,
              name: dish.name,
              vegType: dish.vegType,
              jainFriendly: dish.jainFriendly,
              spiceLevel: dish.spiceLevel,
              allergens: Array.isArray(dish.allergens)
                ? (dish.allergens as string[])
                : [],
              prepMinutes: dish.prepMinutes,
              rating: dish.rating,
            },
            createdAt: now,
            updatedAt: now,
          });

          return {
            cart: this.cloneCart(newCart),
            removedItemsCount,
            previousRestaurantId,
          };
        });
      },
    };
  }
}
