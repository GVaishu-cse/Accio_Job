export type AgentStreamEvent =
  | { type: "conversation"; conversationId: string; title: string }
  | { type: "text_delta"; text: string }
  | {
      type: "tool_call";
      toolName: string;
      status: "running";
      label: string;
    }
  | {
      type: "tool_result";
      toolName: string;
      status: "success" | "error";
      summary: string;
      errorCode?: string;
    }
  | {
      type: "restaurant_results";
      restaurants: Array<Record<string, unknown>>;
    }
  | {
      type: "dish_results";
      restaurant: Record<string, unknown> | null;
      dishes: Array<Record<string, unknown>>;
    }
  | {
      type: "cart_updated";
      cart: Record<string, unknown>;
    }
  | {
      type: "order_preview";
      preview: Record<string, unknown>;
    }
  | {
      type: "order_placed";
      order: Record<string, unknown>;
    }
  | {
      type: "order_tracking";
      tracking: Record<string, unknown>;
    }
  | {
      type: "done";
      conversationId: string;
      messageId: string;
      usage: AgentUsageSummary;
    }
  | { type: "error"; code: string; message: string };

export interface AgentUsageSummary {
  modelName: string;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  durationMs: number;
  toolCallCount: number;
  estimatedCostUsd: number | null;
}

export interface ToolExecutionRecord {
  toolName: string;
  sanitizedArgs: Record<string, unknown>;
  status: "success" | "error";
  summary: string;
  errorCode?: string;
  durationMs: number;
}
