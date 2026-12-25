export type ActionCategory =
  | "READ_ONLY"
  | "REVERSIBLE_CART"
  | "SENSITIVE_FINAL";

export interface ActionPolicyDecision {
  allowed: boolean;
  category: ActionCategory;
  reason?: string;
}

const TOOL_CATEGORY_MAP: Record<string, ActionCategory> = {
  search_restaurants: "READ_ONLY",
  get_menu: "READ_ONLY",
  view_cart: "READ_ONLY",
  track_order: "READ_ONLY",
  preview_order: "READ_ONLY",
  add_to_cart: "REVERSIBLE_CART",
  place_order: "SENSITIVE_FINAL",
  cancel_order: "SENSITIVE_FINAL",
};

/**
 * Classifies MCP tools into Category A (read-only), B (reversible cart),
 * and C (sensitive final actions) and enforces explicit-authorization policy.
 */
export class ActionPolicyService {
  getCategory(toolName: string): ActionCategory | null {
    return TOOL_CATEGORY_MAP[toolName] ?? null;
  }

  evaluate(params: {
    toolName: string;
    userMessage: string;
    hasExplicitOrderConfirmation: boolean;
    hasExplicitCancelConfirmation: boolean;
  }): ActionPolicyDecision {
    const category = this.getCategory(params.toolName);
    if (!category) {
      return {
        allowed: false,
        category: "SENSITIVE_FINAL",
        reason: `Tool "${params.toolName}" is not in the approved allowlist.`,
      };
    }

    if (params.toolName === "place_order" && !params.hasExplicitOrderConfirmation) {
      return {
        allowed: false,
        category,
        reason:
          "Explicit user confirmation is required before placing an order. Preview the order and ask the user to confirm first.",
      };
    }

    if (
      params.toolName === "cancel_order" &&
      !params.hasExplicitCancelConfirmation
    ) {
      return {
        allowed: false,
        category,
        reason:
          "Explicit user intent to cancel is required before cancelling an order.",
      };
    }

    return { allowed: true, category };
  }
}
