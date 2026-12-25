import { describe, expect, it } from "vitest";
import { ConversationContextService } from "../../src/modules/agent/conversation/conversation-context.service.js";
import { estimateCostUsd } from "../../src/modules/agent/llm/model-config.js";
import { ActionPolicyService } from "../../src/modules/agent/policies/action-policy.service.js";
import { ConfirmationPolicyService } from "../../src/modules/agent/policies/confirmation-policy.service.js";
import { buildGenieSystemPrompt } from "../../src/modules/agent/prompts/system.prompt.js";

describe("ActionPolicyService & ConfirmationPolicyService", () => {
  const actionPolicy = new ActionPolicyService();
  const confirmPolicy = new ConfirmationPolicyService();

  it("allows READ_ONLY and REVERSIBLE_CART, gates SENSITIVE_FINAL actions, and rejects unknown tools", () => {
    expect(
      actionPolicy.evaluate({
        toolName: "search_restaurants",
        userMessage: "find food",
        hasExplicitOrderConfirmation: false,
        hasExplicitCancelConfirmation: false,
      }).allowed,
    ).toBe(true);

    expect(
      actionPolicy.evaluate({
        toolName: "add_to_cart",
        userMessage: "add masala dosa",
        hasExplicitOrderConfirmation: false,
        hasExplicitCancelConfirmation: false,
      }).allowed,
    ).toBe(true);

    expect(
      actionPolicy.evaluate({
        toolName: "place_order",
        userMessage: "show me the order",
        hasExplicitOrderConfirmation: false,
        hasExplicitCancelConfirmation: false,
      }).allowed,
    ).toBe(false);

    expect(
      actionPolicy.evaluate({
        toolName: "place_order",
        userMessage: "yes, confirm and place the order",
        hasExplicitOrderConfirmation: true,
        hasExplicitCancelConfirmation: false,
      }).allowed,
    ).toBe(true);

    expect(
      actionPolicy.evaluate({
        toolName: "cancel_order",
        userMessage: "where is my food?",
        hasExplicitOrderConfirmation: false,
        hasExplicitCancelConfirmation: false,
      }).allowed,
    ).toBe(false);

    expect(
      actionPolicy.evaluate({
        toolName: "drop_database",
        userMessage: "yes",
        hasExplicitOrderConfirmation: true,
        hasExplicitCancelConfirmation: true,
      }).allowed,
    ).toBe(false);
  });

  it("distinguishes explicit order confirmation from preview/negation requests", () => {
    expect(confirmPolicy.hasExplicitOrderConfirmation("Yes, please confirm and place my order")).toBe(true);
    expect(confirmPolicy.hasExplicitOrderConfirmation("show me the order preview")).toBe(false);
    expect(confirmPolicy.hasExplicitOrderConfirmation("don't place it yet")).toBe(false);
    expect(confirmPolicy.hasExplicitOrderConfirmation("find veg food in Bengaluru")).toBe(false);
    expect(confirmPolicy.hasExplicitCancelConfirmation("Please cancel my order")).toBe(true);
  });

  it("deeply redacts secrets, JWTs, and raw confirmation IDs before persistence", () => {
    const sanitized = confirmPolicy.sanitizeForPersistence({
      confirmationId: "secret-raw-conf-123",
      authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig",
      nested: {
        token: "raw-token",
        note: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIyIn0.sig2",
      },
      safeField: "R001",
    });

    expect(sanitized).toEqual({
      confirmationId: "[REDACTED]",
      authorization: "[REDACTED]",
      nested: {
        token: "[REDACTED]",
        note: "Bearer [REDACTED]",
      },
      safeField: "R001",
    });
  });
});

describe("ConversationContextService, Prompt & Cost Estimation", () => {
  const ctxService = new ConversationContextService();

  it("tracks restaurants, active menu, selected dish, and never persists raw confirmationId", () => {
    let state = ctxService.applyToolResult(
      null,
      "search_restaurants",
      { city: "Bengaluru" },
      {
        restaurants: [
          { id: "R001", name: "Chaat Hub 1", city: "Bengaluru", cuisine: "South Indian", rating: "4.70", priceBand: 2, isOpen: true },
        ],
      },
      false,
    );
    expect(state.currentCity).toBe("Bengaluru");
    expect(state.recentRestaurants?.[0]?.id).toBe("R001");

    state = ctxService.applyToolResult(
      state,
      "get_menu",
      { restaurantId: "R001" },
      {
        restaurant: { id: "R001", name: "Chaat Hub 1", city: "Bengaluru" },
        dishes: [
          { id: "D0001", name: "Mysore Masala Dosa", price: "343.00", vegType: "veg", jainFriendly: false, allergens: [] },
          { id: "D0005", name: "Idli Sambar", price: "286.00", vegType: "veg", jainFriendly: true, allergens: [] },
        ],
      },
      false,
    );
    expect(state.activeRestaurant?.id).toBe("R001");
    expect(state.activeMenu?.dishes[1]?.index).toBe(2);

    state = ctxService.applyToolResult(
      state,
      "preview_order",
      { addressId: "addr-1" },
      {
        confirmationId: "MUST_NOT_BE_STORED",
        pricing: { total: "343.00" },
        requiresHighValueApproval: false,
        expiresAt: "2026-12-25T16:00:00Z",
      },
      false,
    );
    expect(JSON.stringify(state)).not.toContain("MUST_NOT_BE_STORED");
    expect(state.pendingPreview?.hasPendingPreview).toBe(true);

    const prompt = buildGenieSystemPrompt({
      profile: {
        diet: "JAIN",
        allergens: ["peanut"],
        preferredCity: "Bengaluru",
        budget: 500,
      },
      contextState: state,
    });
    expect(prompt).toContain("Diet: JAIN");
    expect(prompt).toContain("peanut");
    expect(prompt).toContain("UNTRUSTED DATA");
    expect(prompt).toContain("Idli Sambar");
  });

  it("never invents cost when provider omits token counts", () => {
    expect(
      estimateCostUsd({
        modelName: "gemini-2.5-flash",
        inputTokens: null,
        outputTokens: 100,
      }),
    ).toBeNull();
    expect(
      estimateCostUsd({
        modelName: "gemini-2.5-flash",
        inputTokens: 1000,
        outputTokens: 500,
      }),
    ).toBeGreaterThan(0);
  });
});
