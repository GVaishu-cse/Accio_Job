import { trackOrderSchema } from "../schemas/order.schema.js";
import type {
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";

export const TRACK_ORDER_TOOL_NAME = "track_order";
export const TRACK_ORDER_DESCRIPTION =
  "Retrieve the current status, status history, simulated ETA, and last updated timestamp for an order owned by the authenticated user.";

export async function executeTrackOrder(
  rawArgs: unknown,
  context: TrustedMcpContext,
  deps: McpToolDependencies,
) {
  const args = trackOrderSchema.parse(rawArgs);
  return deps.orderService.trackOrder(context.userId, args.orderId);
}
