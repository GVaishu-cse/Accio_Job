import { placeOrderSchema } from "../schemas/order.schema.js";
import type {
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";

export const PLACE_ORDER_TOOL_NAME = "place_order";
export const PLACE_ORDER_DESCRIPTION =
  "Place an order atomically using a valid, unexpired, unused confirmationId returned by preview_order after explicit user confirmation. Orders strictly above INR 2,000 require explicit high-value approval before calling this tool.";

export async function executePlaceOrder(
  rawArgs: unknown,
  context: TrustedMcpContext,
  deps: McpToolDependencies,
) {
  const args = placeOrderSchema.parse(rawArgs);
  const order = await deps.orderService.placeOrder(
    context.userId,
    args.confirmationId,
  );

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    restaurant: order.restaurant,
    items: order.items,
    finalAmount: order.pricing.total,
    pricing: order.pricing,
    currency: order.pricing.currency,
    estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
    placedAt: order.placedAt,
  };
}
