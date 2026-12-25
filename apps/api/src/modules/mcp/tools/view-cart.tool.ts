import { viewCartSchema } from "../schemas/cart.schema.js";
import type {
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";

export const VIEW_CART_TOOL_NAME = "view_cart";
export const VIEW_CART_DESCRIPTION =
  "Retrieve the authenticated user's active cart with items, quantities, server-verified unit prices, item subtotals, cart subtotal, and total item count.";

export async function executeViewCart(
  rawArgs: unknown,
  context: TrustedMcpContext,
  deps: McpToolDependencies,
) {
  const args = viewCartSchema.parse(rawArgs);
  const cart = await deps.cartService.getCart(context.userId);

  return {
    cartId: cart.id,
    status: cart.status,
    restaurant: cart.restaurant,
    items: args.includeDetails
      ? cart.items
      : cart.items.map((item) => ({
          id: item.id,
          dishId: item.dishId,
          name: item.dish.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: item.subtotal,
        })),
    subtotal: cart.subtotal,
    itemCount: cart.itemCount,
    currency: "INR",
    updatedAt: cart.updatedAt,
  };
}
