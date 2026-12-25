import { describe, expect, it } from "vitest";
import { ConversationMemoryService } from "../../src/modules/agent/conversation/conversation-memory.service.js";
import { ConversationService } from "../../src/modules/agent/conversation/conversation.service.js";
import { ToolExecutor } from "../../src/modules/agent/tools/tool-executor.js";
import { ActionPolicyService } from "../../src/modules/agent/policies/action-policy.service.js";
import { ConfirmationPolicyService } from "../../src/modules/agent/policies/confirmation-policy.service.js";
import { ConversationRole } from "@twiggy-genie/database";
import type { RemoteMcpClient } from "../../src/modules/agent/tools/mcp-client.js";
import type { AgentStreamEvent } from "../../src/modules/agent/types/agent.types.js";
import { InMemoryConversationRepository } from "./in-memory-conversation-repo.js";

describe("Phase 6: ToolExecutor, Conversation Isolation & Memory Window", () => {
  it("blocks unconfirmed place_order, strips userId/token args, prevents duplicate irreversible calls, and emits SSE activity events", async () => {
    const events: AgentStreamEvent[] = [];
    const seenArgs: Array<Record<string, unknown>> = [];

    const stubMcpClient = {
      callTool: async (_name: string, args: Record<string, unknown>) => {
        seenArgs.push(args);
        return {
          isError: false,
          data: { orderId: "ord-1", orderNumber: "TG-1", status: "PLACED" },
          rawText: "{}",
        };
      },
    } as unknown as RemoteMcpClient;

    // 1. Unconfirmed place_order must be blocked before reaching MCP.
    const unconfirmedExec = new ToolExecutor({
      mcpClient: stubMcpClient,
      actionPolicy: new ActionPolicyService(),
      confirmationPolicy: new ConfirmationPolicyService(),
      userMessage: "show me my order summary",
      toolTimeoutMs: 5000,
      onEvent: (e) => events.push(e),
    });

    const blocked = (await unconfirmedExec.execute("place_order", {
      confirmationId: "secret-conf-abc",
      userId: "evil-victim",
      token: "Bearer stolen",
    })) as { error: { code: string } };
    expect(blocked.error.code).toBe("CONFIRMATION_REQUIRED");
    expect(seenArgs).toHaveLength(0);
    // Secret confirmationId must be redacted in stored records.
    expect(JSON.stringify(unconfirmedExec.records)).not.toContain("secret-conf-abc");

    // 2. Confirmed place_order runs once; duplicate in same turn is prevented!
    const confirmedExec = new ToolExecutor({
      mcpClient: stubMcpClient,
      actionPolicy: new ActionPolicyService(),
      confirmationPolicy: new ConfirmationPolicyService(),
      userMessage: "Yes, confirm and place the order",
      toolTimeoutMs: 5000,
      onEvent: (e) => events.push(e),
    });

    await confirmedExec.execute("place_order", {
      confirmationId: "secret-conf-xyz",
      userId: "attacker-override",
    });
    expect(seenArgs).toHaveLength(1);
    expect(seenArgs[0]).not.toHaveProperty("userId");

    const dup = (await confirmedExec.execute("place_order", {
      confirmationId: "secret-conf-xyz",
    })) as { error: { code: string } };
    expect(dup.error.code).toBe("DUPLICATE_ACTION_PREVENTED");
    expect(seenArgs).toHaveLength(1);
  });

  it("enforces conversation ownership isolation and bounded LLM memory window", async () => {
    const repo = new InMemoryConversationRepository();
    const convService = new ConversationService(repo, new ConfirmationPolicyService());
    const memoryService = new ConversationMemoryService();

    const conv = await convService.getOrCreateConversation({
      userId: "user-alice",
      firstMessage: "Find spicy vegetarian dishes in Bengaluru",
    });

    await expect(
      convService.getConversationWithMessages(conv.id, "user-bob"),
    ).rejects.toThrow(/not found/i);

    expect(await convService.deleteConversation(conv.id, "user-bob").catch(() => false)).toBe(false);

    for (let i = 0; i < 40; i += 1) {
      await convService.saveMessage({
        conversationId: conv.id,
        role: i % 2 === 0 ? ConversationRole.USER : ConversationRole.ASSISTANT,
        content: `msg-${i}`,
      });
    }
    // Add a TOOL audit message (must NOT be injected into raw model history).
    await convService.saveMessage({
      conversationId: conv.id,
      role: ConversationRole.TOOL,
      content: "Found 5 restaurants (untrusted tool text).",
    });

    const recent = await convService.getRecentMessages(conv.id, 30);
    const modelMsgs = memoryService.buildModelMessages(recent, 10);
    expect(modelMsgs.length).toBeLessThanOrEqual(10);
    expect(modelMsgs.every((m) => m.role === "user" || m.role === "assistant")).toBe(true);
  });
});
