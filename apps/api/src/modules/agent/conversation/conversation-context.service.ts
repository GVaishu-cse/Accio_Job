import type {
  ActiveMenuDishRef,
  RecentRestaurantRef,
  StructuredConversationContext,
} from "../types/conversation.types.js";

/**
 * Updates structured conversational state from MCP tool outputs to resolve
 * references like "cheapest one", "show its menu", and "add the second dish".
 * NEVER stores raw confirmation IDs, tokens, or secrets.
 */
export class ConversationContextService {
  applyToolResult(
    current: StructuredConversationContext | null,
    toolName: string,
    args: Record<string, unknown>,
    resultData: unknown,
    isError: boolean,
  ): StructuredConversationContext {
    const next: StructuredConversationContext = current
      ? structuredClone(current)
      : {};

    if (isError || typeof resultData !== "object" || resultData === null) {
      return next;
    }

    const data = resultData as Record<string, unknown>;

    if (toolName === "search_restaurants") {
      if (typeof args.city === "string" && args.city.trim()) {
        next.currentCity = args.city.trim();
      }
      if (Array.isArray(data.restaurants)) {
        next.recentRestaurants = data.restaurants
          .slice(0, 15)
          .map((item) => {
            const r = item as Record<string, unknown>;
            return {
              id: String(r.id ?? ""),
              name: String(r.name ?? ""),
              city: String(r.city ?? ""),
              cuisine: String(r.cuisine ?? ""),
              rating: String(r.rating ?? ""),
              priceBand: typeof r.priceBand === "number" ? r.priceBand : 0,
              isOpen: Boolean(r.isOpen),
            } satisfies RecentRestaurantRef;
          })
          .filter((r) => r.id.length > 0);
      }
    }

    if (toolName === "get_menu") {
      const restaurant = data.restaurant as Record<string, unknown> | undefined;
      if (restaurant && typeof restaurant.id === "string") {
        next.activeRestaurant = {
          id: restaurant.id,
          name: String(restaurant.name ?? restaurant.id),
        };
        if (typeof restaurant.city === "string") {
          next.currentCity = restaurant.city;
        }
      }
      if (Array.isArray(data.dishes) && restaurant && typeof restaurant.id === "string") {
        next.activeMenu = {
          restaurantId: restaurant.id,
          restaurantName: String(restaurant.name ?? restaurant.id),
          dishes: data.dishes.slice(0, 30).map((item, idx) => {
            const d = item as Record<string, unknown>;
            return {
              index: idx + 1,
              id: String(d.id ?? ""),
              name: String(d.name ?? ""),
              price: String(d.price ?? ""),
              vegType: String(d.vegType ?? ""),
              jainFriendly: Boolean(d.jainFriendly),
              allergens: Array.isArray(d.allergens)
                ? d.allergens.filter((a): a is string => typeof a === "string")
                : [],
            } satisfies ActiveMenuDishRef;
          }),
        };
      }
    }

    if (toolName === "add_to_cart") {
      const restaurant = data.restaurant as Record<string, unknown> | undefined;
      if (restaurant && typeof restaurant.id === "string") {
        next.activeRestaurant = {
          id: restaurant.id,
          name: String(restaurant.name ?? restaurant.id),
        };
      }
      if (typeof args.dishId === "string") {
        const matched = next.activeMenu?.dishes.find((d) => d.id === args.dishId);
        if (matched && restaurant && typeof restaurant.id === "string") {
          next.selectedDish = {
            id: matched.id,
            name: matched.name,
            restaurantId: restaurant.id,
          };
        }
      }
    }

    if (toolName === "preview_order") {
      const restaurant = data.restaurant as Record<string, unknown> | undefined;
      const pricing = data.pricing as Record<string, unknown> | undefined;
      // Intentionally NEVER store raw confirmationId in contextState!
      next.pendingPreview = {
        hasPendingPreview: true,
        restaurantId:
          restaurant && typeof restaurant.id === "string"
            ? restaurant.id
            : undefined,
        total:
          pricing && typeof pricing.total === "string"
            ? pricing.total
            : undefined,
        requiresHighValueApproval: Boolean(data.requiresHighValueApproval),
        expiresAt:
          typeof data.expiresAt === "string" ? data.expiresAt : undefined,
      };
    }

    if (toolName === "place_order") {
      next.pendingPreview = { hasPendingPreview: false };
    }

    return next;
  }
}
