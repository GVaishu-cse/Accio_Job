import { describe, expect, it, vi } from "vitest";
import { SensitiveDataFilter } from "../../security/output-security/sensitive-data-filter.js";
import { ActionPolicyService } from "../policies/action-policy.service.js";
import { ConfirmationPolicyService } from "../policies/confirmation-policy.service.js";
import { ToolExecutor } from "../tools/tool-executor.js";
import type { RemoteMcpClient } from "../tools/mcp-client.js";
import type { AgentStreamEvent } from "../types/agent.types.js";

describe("Phase 9 streaming commerce events & AQ key redaction", () => {
  it("redacts AQ.-prefixed Google API keys cleanly", () => {
    const filter = new SensitiveDataFilter();
    const leaked = "Key is AQ.FakeExampleKeyValueForUnitTestOnly1234567890abcd";
    expect(filter.redactString(leaked)).toBe("Key is [REDACTED_API_KEY]");
  });

  it("emits structured restaurant_results, cart_updated, and order_preview events from real tool output", async () => {
    const events: AgentStreamEvent[] = [];
    const mockMcp = {
      callTool: vi.fn(async (name: string) => {
        if (name === "search_restaurants") {
          return {
            isError: false,
            rawText: "",
            data: { restaurants: [{ id: "R001", name: "Chaat Hub 1" }] },
          };
        }
        if (name === "add_to_cart") {
          return {
            isError: false,
            rawText: "",
            data: { cartId: "cart-1", itemCount: 1, subtotal: "286.00", items: [] },
          };
        }
        return {
          isError: false,
          rawText: "",
          data: {
            confirmationId: "CONF-LIVE-XYZ",
            requiresHighValueApproval: false,
            pricing: { total: "286.00", currency: "INR" },
          },
        };
      }),
    } as unknown as RemoteMcpClient;

    const executor = new ToolExecutor({
      mcpClient: mockMcp,
      actionPolicy: new ActionPolicyService(),
      confirmationPolicy: new ConfirmationPolicyService(),
      userMessage: "Find restaurants and prepare my order preview",
      toolTimeoutMs: 5000,
      onEvent: (ev) => events.push(ev),
    });

    await executor.execute("search_restaurants", { city: "Bengaluru" });
    await executor.execute("add_to_cart", { dishId: "D0005", quantity: 1 });
    await executor.execute("preview_order", { addressId: "00000000-0000-0000-0000-000000000001" });

    expect(events.some((e) => e.type === "restaurant_results")).toBe(true);
    expect(events.some((e) => e.type === "cart_updated")).toBe(true);
    const previewEvent = events.find((e) => e.type === "order_preview");
    expect(previewEvent).toBeDefined();
    if (previewEvent && previewEvent.type === "order_preview") {
      expect(previewEvent.preview.confirmationId).toBe("CONF-LIVE-XYZ");
    }
  });
});
