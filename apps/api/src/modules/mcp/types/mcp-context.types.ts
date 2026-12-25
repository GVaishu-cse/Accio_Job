import type { UserRole } from "@twiggy-genie/database";
import type { CartService } from "../../cart/cart.service.js";
import type { MenuService } from "../../menus/menu.service.js";
import type { OrderService } from "../../orders/order.service.js";
import type { RestaurantService } from "../../restaurants/restaurant.service.js";

/**
 * Trusted identity context created ONLY after successful Bearer JWT verification.
 * Never populated from MCP tool arguments.
 */
export interface TrustedMcpContext {
  userId: string;
  role: UserRole;
  isEvaluationUser: boolean;
  requestId: string;
}

export interface McpToolDependencies {
  restaurantService: RestaurantService;
  menuService: MenuService;
  cartService: CartService;
  orderService: OrderService;
}

export interface McpAuditEvent {
  event:
    | "mcp.session_initialized"
    | "mcp.session_closed"
    | "mcp.tool_start"
    | "mcp.tool_complete";
  tool?: string;
  userId: string;
  isEvaluationUser: boolean;
  requestId: string;
  durationMs?: number;
  isError?: boolean;
  errorCode?: string;
  sessionId?: string;
}

export type McpAuditLogger = (event: McpAuditEvent) => void;
