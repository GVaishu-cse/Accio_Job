import { cancelOrderSchema } from "../schemas/order.schema.js";
import type {
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";

export const CANCEL_ORDER_TOOL_NAME = "cancel_order";
export const CANCEL_ORDER_DESCRIPTION =
  "Cancel an eligible order (PLACED status only) owned by the authenticated user and record the cancellation reason.";

export async function executeCancelOrder(
  rawArgs: unknown,
  context: TrustedMcpContext,
  deps: McpToolDependencies,
) {
  const args = cancelOrderSchema.parse(rawArgs);
  return deps.orderService.cancelOrder(context.userId, args.orderId, {
    reason: args.reason,
  });
}
