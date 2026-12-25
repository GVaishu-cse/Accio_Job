import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  addToCartInputShape,
  viewCartInputShape,
} from "../schemas/cart.schema.js";
import { getMenuInputShape } from "../schemas/menu.schema.js";
import {
  cancelOrderInputShape,
  placeOrderInputShape,
  previewOrderInputShape,
  trackOrderInputShape,
} from "../schemas/order.schema.js";
import { searchRestaurantsInputShape } from "../schemas/restaurant.schema.js";
import {
  ADD_TO_CART_DESCRIPTION,
  ADD_TO_CART_TOOL_NAME,
  executeAddToCart,
} from "../tools/add-to-cart.tool.js";
import {
  CANCEL_ORDER_DESCRIPTION,
  CANCEL_ORDER_TOOL_NAME,
  executeCancelOrder,
} from "../tools/cancel-order.tool.js";
import {
  GET_MENU_DESCRIPTION,
  GET_MENU_TOOL_NAME,
  executeGetMenu,
} from "../tools/get-menu.tool.js";
import {
  PLACE_ORDER_DESCRIPTION,
  PLACE_ORDER_TOOL_NAME,
  executePlaceOrder,
} from "../tools/place-order.tool.js";
import {
  PREVIEW_ORDER_DESCRIPTION,
  PREVIEW_ORDER_TOOL_NAME,
  executePreviewOrder,
} from "../tools/preview-order.tool.js";
import {
  SEARCH_RESTAURANTS_DESCRIPTION,
  SEARCH_RESTAURANTS_TOOL_NAME,
  executeSearchRestaurants,
} from "../tools/search-restaurants.tool.js";
import {
  TRACK_ORDER_DESCRIPTION,
  TRACK_ORDER_TOOL_NAME,
  executeTrackOrder,
} from "../tools/track-order.tool.js";
import {
  VIEW_CART_DESCRIPTION,
  VIEW_CART_TOOL_NAME,
  executeViewCart,
} from "../tools/view-cart.tool.js";
import type {
  McpAuditLogger,
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";
import {
  buildMcpErrorResult,
  buildMcpSuccessResult,
  mapToMcpError,
} from "./mcp-error-mapper.service.js";

export const MANDATORY_MCP_TOOL_NAMES = [
  SEARCH_RESTAURANTS_TOOL_NAME,
  GET_MENU_TOOL_NAME,
  ADD_TO_CART_TOOL_NAME,
  VIEW_CART_TOOL_NAME,
  PREVIEW_ORDER_TOOL_NAME,
  PLACE_ORDER_TOOL_NAME,
  TRACK_ORDER_TOOL_NAME,
  CANCEL_ORDER_TOOL_NAME,
] as const;

function wrapToolHandler(
  toolName: string,
  context: TrustedMcpContext,
  auditLogger: McpAuditLogger | undefined,
  executor: (args: unknown) => Promise<unknown>,
) {
  return async (args: unknown) => {
    const start = Date.now();
    // Never log tool arguments (may include raw confirmationId or user text).
    auditLogger?.({
      event: "mcp.tool_start",
      tool: toolName,
      userId: context.userId,
      isEvaluationUser: context.isEvaluationUser,
      requestId: context.requestId,
    });

    try {
      const result = await executor(args ?? {});
      auditLogger?.({
        event: "mcp.tool_complete",
        tool: toolName,
        userId: context.userId,
        isEvaluationUser: context.isEvaluationUser,
        requestId: context.requestId,
        durationMs: Date.now() - start,
        isError: false,
      });
      return buildMcpSuccessResult(result);
    } catch (err) {
      const mapped = mapToMcpError(err);
      auditLogger?.({
        event: "mcp.tool_complete",
        tool: toolName,
        userId: context.userId,
        isEvaluationUser: context.isEvaluationUser,
        requestId: context.requestId,
        durationMs: Date.now() - start,
        isError: true,
        errorCode: mapped.code,
      });
      return buildMcpErrorResult(mapped);
    }
  };
}

/**
 * Registers all eight mandatory Twiggy Genie MCP tools on an McpServer instance
 * bound immutably to a single verified principal context.
 */
export function registerTwiggyMcpTools(
  server: McpServer,
  context: TrustedMcpContext,
  deps: McpToolDependencies,
  auditLogger?: McpAuditLogger,
): void {
  server.registerTool(
    SEARCH_RESTAURANTS_TOOL_NAME,
    {
      description: SEARCH_RESTAURANTS_DESCRIPTION,
      inputSchema: searchRestaurantsInputShape,
    },
    wrapToolHandler(SEARCH_RESTAURANTS_TOOL_NAME, context, auditLogger, (args) =>
      executeSearchRestaurants(args, context, deps),
    ),
  );

  server.registerTool(
    GET_MENU_TOOL_NAME,
    {
      description: GET_MENU_DESCRIPTION,
      inputSchema: getMenuInputShape,
    },
    wrapToolHandler(GET_MENU_TOOL_NAME, context, auditLogger, (args) =>
      executeGetMenu(args, context, deps),
    ),
  );

  server.registerTool(
    ADD_TO_CART_TOOL_NAME,
    {
      description: ADD_TO_CART_DESCRIPTION,
      inputSchema: addToCartInputShape,
    },
    wrapToolHandler(ADD_TO_CART_TOOL_NAME, context, auditLogger, (args) =>
      executeAddToCart(args, context, deps),
    ),
  );

  server.registerTool(
    VIEW_CART_TOOL_NAME,
    {
      description: VIEW_CART_DESCRIPTION,
      inputSchema: viewCartInputShape,
    },
    wrapToolHandler(VIEW_CART_TOOL_NAME, context, auditLogger, (args) =>
      executeViewCart(args, context, deps),
    ),
  );

  server.registerTool(
    PREVIEW_ORDER_TOOL_NAME,
    {
      description: PREVIEW_ORDER_DESCRIPTION,
      inputSchema: previewOrderInputShape,
    },
    wrapToolHandler(PREVIEW_ORDER_TOOL_NAME, context, auditLogger, (args) =>
      executePreviewOrder(args, context, deps),
    ),
  );

  server.registerTool(
    PLACE_ORDER_TOOL_NAME,
    {
      description: PLACE_ORDER_DESCRIPTION,
      inputSchema: placeOrderInputShape,
    },
    wrapToolHandler(PLACE_ORDER_TOOL_NAME, context, auditLogger, (args) =>
      executePlaceOrder(args, context, deps),
    ),
  );

  server.registerTool(
    TRACK_ORDER_TOOL_NAME,
    {
      description: TRACK_ORDER_DESCRIPTION,
      inputSchema: trackOrderInputShape,
    },
    wrapToolHandler(TRACK_ORDER_TOOL_NAME, context, auditLogger, (args) =>
      executeTrackOrder(args, context, deps),
    ),
  );

  server.registerTool(
    CANCEL_ORDER_TOOL_NAME,
    {
      description: CANCEL_ORDER_DESCRIPTION,
      inputSchema: cancelOrderInputShape,
    },
    wrapToolHandler(CANCEL_ORDER_TOOL_NAME, context, auditLogger, (args) =>
      executeCancelOrder(args, context, deps),
    ),
  );
}
