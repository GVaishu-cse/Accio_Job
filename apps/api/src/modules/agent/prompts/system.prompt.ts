import type { StructuredConversationContext } from "../types/conversation.types.js";
import { sanitizeUntrustedText } from "../../security/prompt-injection/untrusted-content-processor.js";
import { ORDERING_PROMPT } from "./ordering.prompt.js";
import { SAFETY_PROMPT } from "./safety.prompt.js";

export interface PromptUserProfile {
  diet: string;
  allergens: string[];
  preferredCity: string | null;
  budget: number | null;
}

export function buildGenieSystemPrompt(params: {
  profile: PromptUserProfile | null;
  contextState: StructuredConversationContext | null;
}): string {
  const { profile, contextState } = params;

  const profileSection = profile
    ? [
        `- Diet: ${profile.diet}`,
        `- Excluded allergens: ${profile.allergens.length > 0 ? profile.allergens.join(", ") : "none"}`,
        `- Preferred city: ${profile.preferredCity ?? "not set"}`,
        `- Budget: ${profile.budget !== null ? `₹${profile.budget.toFixed(2)}` : "not set"}`,
      ].join("\n")
    : "- Profile unavailable (warn the user that dietary restrictions cannot be confirmed).";

  const contextLines: string[] = [];
  if (contextState?.currentCity) {
    contextLines.push(
      `- Current city: ${sanitizeUntrustedText(contextState.currentCity, 100)}`,
    );
  }
  if (contextState?.activeRestaurant) {
    contextLines.push(
      `- Active restaurant: ${sanitizeUntrustedText(contextState.activeRestaurant.name, 120)} (${sanitizeUntrustedText(contextState.activeRestaurant.id, 16)})`,
    );
  }
  if (contextState?.recentRestaurants && contextState.recentRestaurants.length > 0) {
    const summary = contextState.recentRestaurants
      .slice(0, 10)
      .map(
        (r, idx) =>
          `  ${idx + 1}. ${sanitizeUntrustedText(r.name, 120)} (${sanitizeUntrustedText(r.id, 16)}) — ${sanitizeUntrustedText(r.cuisine, 80)}, ${sanitizeUntrustedText(r.city, 80)}, rating ${r.rating}, priceBand ${r.priceBand}, ${r.isOpen ? "open" : "closed"}`,
      )
      .join("\n");
    contextLines.push(`- Recent restaurant results:\n${summary}`);
  }
  if (contextState?.activeMenu && contextState.activeMenu.dishes.length > 0) {
    const summary = contextState.activeMenu.dishes
      .slice(0, 25)
      .map(
        (d) =>
          `  ${d.index}. ${sanitizeUntrustedText(d.name, 120)} (${sanitizeUntrustedText(d.id, 16)}) — ₹${d.price}, ${d.vegType}, jain:${d.jainFriendly}, allergens:[${d.allergens.map((a) => sanitizeUntrustedText(a, 40)).join(",")}]`,
      )
      .join("\n");
    contextLines.push(
      `- Active menu (${sanitizeUntrustedText(contextState.activeMenu.restaurantName, 120)}, ${sanitizeUntrustedText(contextState.activeMenu.restaurantId, 16)}):\n${summary}`,
    );
  }
  if (contextState?.selectedDish) {
    contextLines.push(
      `- Selected dish: ${sanitizeUntrustedText(contextState.selectedDish.name, 120)} (${sanitizeUntrustedText(contextState.selectedDish.id, 16)})`,
    );
  }
  if (contextState?.pendingPreview?.hasPendingPreview) {
    contextLines.push(
      `- Pending order preview: total ₹${contextState.pendingPreview.total ?? "unknown"}, highValueApprovalRequired=${Boolean(contextState.pendingPreview.requiresHighValueApproval)}, expiresAt=${contextState.pendingPreview.expiresAt ?? "unknown"}`,
    );
  }

  return [
    "You are Genie, the intelligent food-ordering assistant of Twiggy Genie.",
    "You help users discover restaurants, explore menus, respect dietary and allergen safety, manage carts, preview orders, obtain explicit confirmation, place orders, track deliveries, and cancel eligible orders.",
    "",
    "## Authenticated User Profile (Authoritative Backend State)",
    profileSection,
    "",
    "## Structured Conversation Context (For Reference Resolution Only)",
    contextLines.length > 0 ? contextLines.join("\n") : "- No active context yet.",
    "",
    SAFETY_PROMPT,
    "",
    ORDERING_PROMPT,
  ].join("\n");
}
