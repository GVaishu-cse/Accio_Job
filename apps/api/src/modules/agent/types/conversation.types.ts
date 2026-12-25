import type { ConversationRole } from "@twiggy-genie/database";

export interface RecentRestaurantRef {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: string;
  priceBand: number;
  isOpen: boolean;
}

export interface ActiveMenuDishRef {
  index: number;
  id: string;
  name: string;
  price: string;
  vegType: string;
  jainFriendly: boolean;
  allergens: string[];
}

/**
 * Structured conversational state persisted alongside the conversation.
 * NEVER stores Bearer tokens, passwords, or raw confirmation IDs.
 */
export interface StructuredConversationContext {
  currentCity?: string;
  activeRestaurant?: { id: string; name: string };
  recentRestaurants?: RecentRestaurantRef[];
  activeMenu?: {
    restaurantId: string;
    restaurantName: string;
    dishes: ActiveMenuDishRef[];
  };
  selectedDish?: { id: string; name: string; restaurantId: string };
  pendingPreview?: {
    hasPendingPreview: boolean;
    restaurantId?: string;
    total?: string;
    requiresHighValueApproval?: boolean;
    expiresAt?: string;
  };
}

export interface ConversationEntity {
  id: string;
  userId: string;
  title: string;
  contextState: StructuredConversationContext | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConversationMessageEntity {
  id: string;
  conversationId: string;
  role: ConversationRole;
  content: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}
