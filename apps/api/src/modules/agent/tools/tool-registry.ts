import { MANDATORY_MCP_TOOL_NAMES } from "../../mcp/services/mcp-tool-registry.service.js";

const ALLOWED_TOOL_SET = new Set<string>(MANDATORY_MCP_TOOL_NAMES);

const TOOL_ACTIVITY_LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants...",
  get_menu: "Browsing the menu...",
  add_to_cart: "Adding items to your cart...",
  view_cart: "Checking your cart...",
  preview_order: "Preparing your order preview...",
  place_order: "Placing your order...",
  track_order: "Checking your order status...",
  cancel_order: "Cancelling your order...",
};

export function isAllowedMcpTool(toolName: string): boolean {
  return ALLOWED_TOOL_SET.has(toolName);
}

export function getToolActivityLabel(toolName: string): string {
  return TOOL_ACTIVITY_LABELS[toolName] ?? `Running ${toolName}...`;
}
