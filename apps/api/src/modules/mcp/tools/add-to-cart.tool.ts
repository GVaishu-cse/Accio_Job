import { addToCartSchema } from "../schemas/cart.schema.js";
import type {
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";

export const ADD_TO_CART_TOOL_NAME = "add_to_cart";
export const ADD_TO_CART_DESCRIPTION =
  "Add a dish to the authenticated user's cart. Backend strictly enforces restaurant availability, dietary restrictions, allergen exclusions, server-side pricing, and single-restaurant cart integrity.";

export async function executeAddToCart(
  rawArgs: unknown,
  context: TrustedMcpContext,
  deps: McpToolDependencies,
) {
  const args = addToCartSchema.parse(rawArgs);
  const { cart } = await deps.cartService.addItem(context.userId, {
    dishId: args.dishId,
    quantity: args.quantity,
  });

  return {
    cartId: cart.id,
    status: cart.status,
    restaurant: cart.restaurant,
    items: cart.items,
    subtotal: cart.subtotal,
    total: cart.subtotal,
    itemCount: cart.itemCount,
    currency: "INR",
  };
}
