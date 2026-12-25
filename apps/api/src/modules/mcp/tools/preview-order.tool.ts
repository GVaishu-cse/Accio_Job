import { previewOrderSchema } from "../schemas/order.schema.js";
import type {
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";

export const PREVIEW_ORDER_TOOL_NAME = "preview_order";
export const PREVIEW_ORDER_DESCRIPTION =
  "Validate the authenticated user's active cart, compute trusted pricing and simulated delivery ETA, and issue a short-lived one-time confirmationId required by place_order. Always show the preview and ask for explicit user confirmation before placing an order.";

export async function executePreviewOrder(
  rawArgs: unknown,
  context: TrustedMcpContext,
  deps: McpToolDependencies,
) {
  const args = previewOrderSchema.parse(rawArgs);
  return deps.orderService.previewOrder(context.userId, {
    addressId: args.addressId,
    specialInstructions: args.specialInstructions,
  });
}
