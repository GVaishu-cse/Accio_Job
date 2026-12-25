import type {
  CartRestaurantSummary,
  Dish,
  Order,
  OrderPreview,
  OrderTracking,
  Restaurant,
} from "@/types/api";

export type ChatPhase =
  | "IDLE"
  | "SUBMITTING"
  | "STREAMING"
  | "TOOL_RUNNING"
  | "AWAITING_USER_INPUT"
  | "AWAITING_ORDER_CONFIRMATION"
  | "AWAITING_HIGH_VALUE_APPROVAL"
  | "COMPLETED"
  | "ERROR";

export interface ConversationSummary {
  id: string;
  title: string;
  contextState: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedConversationMessage {
  id: string;
  role: "USER" | "ASSISTANT" | "TOOL";
  content: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ToolActivityItem {
  id: string;
  toolName: string;
  label: string;
  status: "pending" | "running" | "success" | "error";
  summary?: string;
  errorCode?: string;
}

export interface ChatCartSnapshot {
  cartId: string | null;
  status: string;
  restaurant: CartRestaurantSummary | null;
  items: Array<{
    id?: string;
    dishId: string;
    quantity: number;
    unitPrice: string;
    subtotal?: string;
    dish?: {
      id?: string;
      name: string;
      vegType: "veg" | "egg" | "nonveg";
      jainFriendly: boolean;
      allergens?: string[];
    };
  }>;
  subtotal: string;
  itemCount: number;
}

export interface ChatOrderPlacedSummary {
  orderId?: string;
  id?: string;
  orderNumber: string;
  status: Order["status"];
  restaurant: { id: string; name: string; city: string; cuisine: string };
  finalAmount?: string;
  pricing?: Order["pricing"];
  currency?: string;
  estimatedDeliveryMinutes?: number | null;
  placedAt?: string;
}

export interface ChatTurnMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  isStreaming?: boolean;
  error?: { code: string; message: string };
  toolActivities: ToolActivityItem[];
  restaurants?: Restaurant[];
  dishResults?: {
    restaurant: Restaurant | null;
    dishes: Dish[];
  };
  cartSnapshot?: ChatCartSnapshot;
  orderPreview?: OrderPreview;
  orderPlaced?: ChatOrderPlacedSummary;
  orderTracking?: Partial<OrderTracking> & {
    orderId?: string;
    orderNumber?: string;
    status?: string;
  };
}

export interface AgentUsageSummary {
  modelName: string;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  durationMs: number;
  toolCallCount: number;
  estimatedCostUsd: number | null;
}

export type ChatStreamEvent =
  | { type: "conversation"; conversationId: string; title: string }
  | { type: "text_delta"; text: string }
  | { type: "tool_call"; toolName: string; status: "running"; label: string }
  | {
      type: "tool_result";
      toolName: string;
      status: "success" | "error";
      summary: string;
      errorCode?: string;
    }
  | { type: "restaurant_results"; restaurants: Restaurant[] }
  | {
      type: "dish_results";
      restaurant: Restaurant | null;
      dishes: Dish[];
    }
  | { type: "cart_updated"; cart: ChatCartSnapshot }
  | { type: "order_preview"; preview: OrderPreview }
  | { type: "order_placed"; order: ChatOrderPlacedSummary }
  | { type: "order_tracking"; tracking: ChatTurnMessage["orderTracking"] }
  | {
      type: "done";
      conversationId: string;
      messageId: string;
      usage: AgentUsageSummary;
    }
  | { type: "error"; code: string; message: string };
