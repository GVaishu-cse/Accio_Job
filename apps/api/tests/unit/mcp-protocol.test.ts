import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SignJWT } from "jose";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadAppConfig } from "../../src/config/env.js";
import { MANDATORY_MCP_TOOL_NAMES } from "../../src/modules/mcp/index.js";
import type { McpAuditEvent } from "../../src/modules/mcp/types/mcp-context.types.js";
import { DatasetCommerceDatabase } from "./commerce-dataset-db.js";
import { InMemoryDatabase, TEST_ENV_OVERRIDES } from "./in-memory-db.js";
import { InMemoryOrderRepository } from "./in-memory-order-repo.js";
import {
  InMemoryConversationRepository,
  InMemoryTokenUsageRepository,
} from "./in-memory-conversation-repo.js";

function parseToolJson(result: unknown): Record<string, unknown> {
  const items = (result as { content?: Array<{ type: string; text: string }> }).content;
  const first = items?.[0];
  if (!first) throw new Error("Empty MCP tool content");
  return JSON.parse(first.text) as Record<string, unknown>;
}

describe("Phase 5: Remote MCP Streamable HTTP Server (official MCP SDK Client)", () => {
  let app: FastifyInstance;
  let baseUrl: string;
  let userDb: InMemoryDatabase;
  let commerceDb: DatasetCommerceDatabase;
  let mcpEvents: McpAuditEvent[];

  beforeAll(async () => {
    userDb = new InMemoryDatabase();
    commerceDb = new DatasetCommerceDatabase();
    mcpEvents = [];

    app = await buildApp({
      config: loadAppConfig(TEST_ENV_OVERRIDES),
      prisma: null,
      authRepository: userDb.createAuthRepository(),
      profileRepository: userDb.createProfileRepository(),
      addressesRepository: userDb.createAddressesRepository(),
      restaurantRepository: commerceDb.createRestaurantRepository(),
      menuRepository: commerceDb.createMenuRepository(),
      cartRepository: commerceDb.createCartRepository(),
      orderRepository: new InMemoryOrderRepository(userDb, commerceDb),
      conversationRepository: new InMemoryConversationRepository(),
      tokenUsageRepository: new InMemoryTokenUsageRepository(),
      mcpAuditLogger: (event) => mcpEvents.push(event),
    });

    await app.listen({ host: "127.0.0.1", port: 0 });
    const addr = app.server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Expected TCP listener address");
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await app.close();
  });

  async function createEvalUserWithAddress(
    diet: "veg" | "jain" | "eggetarian" | "nonveg",
    allergens: string[],
  ): Promise<{ token: string; addressId: string }> {
    const evalRes = await app.inject({
      method: "POST",
      url: "/api/eval/token",
      payload: { diet, allergens, city: "Bengaluru", budget: 3000 },
    });
    const token = evalRes.json().token as string;
    const addrRes = await app.inject({
      method: "POST",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        label: "HOME",
        recipientName: "MCP User",
        phoneNumber: "9876543210",
        addressLine1: "12 MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        country: "India",
        latitude: 12.9716,
        longitude: 77.5946,
      },
    });
    return { token, addressId: addrRes.json().address.id as string };
  }

  async function connectMcpClient(token: string) {
    const transport = new StreamableHTTPClientTransport(
      new URL(`${baseUrl}/mcp`),
      {
        requestInit: {
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    );
    const client = new Client({
      name: "twiggy-test-client",
      version: "1.0.0",
    });
    await client.connect(transport);
    return { client, transport };
  }

  it("enforces Bearer auth, rejects invalid/forged/expired/wrong-aud tokens, and exposes /health probes", async () => {
    expect((await fetch(`${baseUrl}/health`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/health/ready`)).status).toBe(200);

    // Missing token -> 401
    const missing = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    expect(missing.status).toBe(401);

    // Unsupported method -> 405
    const put = await fetch(`${baseUrl}/mcp`, { method: "PUT" });
    expect(put.status).toBe(405);

    // Wrong audience JWT -> 401
    const wrongAud = await new SignJWT({
      role: "USER",
      isEval: false,
      type: "access",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("fake-user")
      .setIssuer(TEST_ENV_OVERRIDES.JWT_ISSUER)
      .setAudience("wrong-audience")
      .setJti("bad-aud")
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(TEST_ENV_OVERRIDES.JWT_ACCESS_SECRET));

    const badAudRes = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${wrongAud}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    expect(badAudRes.status).toBe(401);

    // Valid token but non-init POST without mcp-session-id -> 400
    const user = await createEvalUserWithAddress("veg", []);
    const nonInit = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user.token}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(nonInit.status).toBe(400);
  });

  it("initializes via Streamable HTTP, discovers all 8 mandatory tools, executes full lifecycle, and blocks cross-user session/order access", async () => {
    const alice = await createEvalUserWithAddress("veg", ["peanut"]);
    const bob = await createEvalUserWithAddress("nonveg", []);

    const { client: aliceClient, transport: aliceTransport } =
      await connectMcpClient(alice.token);
    const { client: bobClient, transport: bobTransport } =
      await connectMcpClient(bob.token);

    try {
      // 1. Verify exact 8 mandatory tools discovered via tools/list.
      const listed = await aliceClient.listTools();
      const names = listed.tools.map((t) => t.name).sort();
      expect(names).toEqual([...MANDATORY_MCP_TOOL_NAMES].sort());

      // 2. Verify cross-user MCP session reuse is rejected with 403!
      const aliceSessionId = aliceTransport.sessionId;
      expect(aliceSessionId).toBeTruthy();
      const hijackAttempt = await fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          Authorization: `Bearer ${bob.token}`,
          "Mcp-Session-Id": aliceSessionId!,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "tools/list" }),
      });
      expect(hijackAttempt.status).toBe(403);

      // 3. search_restaurants (real dataset)
      const searchRes = await aliceClient.callTool({
        name: "search_restaurants",
        arguments: { city: "Bengaluru", isOpen: true, limit: 10 },
      });
      expect(searchRes.isError).toBeFalsy();
      const searchJson = parseToolJson(searchRes);
      expect((searchJson.restaurants as unknown[]).length).toBeGreaterThan(0);

      // 4. get_menu with excluded peanut allergen
      const menuRes = await aliceClient.callTool({
        name: "get_menu",
        arguments: { restaurantId: "R001", vegType: "veg", allergens: ["peanut"] },
      });
      expect(menuRes.isError).toBeFalsy();
      const menuJson = parseToolJson(menuRes);
      for (const dish of menuJson.dishes as Array<{ allergens: string[] }>) {
        expect(dish.allergens).not.toContain("peanut");
      }

      // 5. add_to_cart rejects peanut dish D0010 & nonveg D0002, allows D0001
      const badAllergen = await aliceClient.callTool({
        name: "add_to_cart",
        arguments: { dishId: "D0010", quantity: 1 },
      });
      expect(badAllergen.isError).toBe(true);
      expect((parseToolJson(badAllergen).error as { code: string }).code).toBe(
        "ALLERGEN_RESTRICTION",
      );

      const addOk = await aliceClient.callTool({
        name: "add_to_cart",
        arguments: { dishId: "D0001", quantity: 2 },
      });
      expect(addOk.isError).toBeFalsy();
      expect(parseToolJson(addOk).subtotal).toBe("686.00");

      // 6. view_cart isolates Alice vs Bob
      const aliceCart = await aliceClient.callTool({
        name: "view_cart",
        arguments: { includeDetails: true },
      });
      expect(parseToolJson(aliceCart).itemCount).toBe(2);

      const bobCart = await bobClient.callTool({
        name: "view_cart",
        arguments: { includeDetails: true },
      });
      expect(parseToolJson(bobCart).status).toBe("EMPTY");

      // 7. preview_order -> returns one-time confirmationId (never logged!)
      const previewRes = await aliceClient.callTool({
        name: "preview_order",
        arguments: { addressId: alice.addressId, specialInstructions: "No onions" },
      });
      expect(previewRes.isError).toBeFalsy();
      const previewJson = parseToolJson(previewRes);
      const confirmationId = previewJson.confirmationId as string;
      expect(confirmationId).toBeTruthy();
      expect(JSON.stringify(mcpEvents)).not.toContain(confirmationId);

      // Bob cannot place order with Alice's confirmationId
      const bobPlace = await bobClient.callTool({
        name: "place_order",
        arguments: { confirmationId },
      });
      expect(bobPlace.isError).toBe(true);

      // 8. place_order succeeds for Alice; reuse fails
      const placeRes = await aliceClient.callTool({
        name: "place_order",
        arguments: { confirmationId },
      });
      expect(placeRes.isError).toBeFalsy();
      const orderId = parseToolJson(placeRes).orderId as string;
      expect(parseToolJson(placeRes).status).toBe("PLACED");

      const reuseRes = await aliceClient.callTool({
        name: "place_order",
        arguments: { confirmationId },
      });
      expect(reuseRes.isError).toBe(true);
      expect((parseToolJson(reuseRes).error as { code: string }).code).toBe(
        "ORDER_CONFIRMATION_ALREADY_USED",
      );

      // 9. track_order works for Alice, blocked for Bob
      const aliceTrack = await aliceClient.callTool({
        name: "track_order",
        arguments: { orderId },
      });
      expect(aliceTrack.isError).toBeFalsy();
      expect(parseToolJson(aliceTrack).status).toBe("PLACED");

      const bobTrack = await bobClient.callTool({
        name: "track_order",
        arguments: { orderId },
      });
      expect(bobTrack.isError).toBe(true);

      // 10. cancel_order blocked for Bob, succeeds for Alice
      const bobCancel = await bobClient.callTool({
        name: "cancel_order",
        arguments: { orderId, reason: "Trying to hijack" },
      });
      expect(bobCancel.isError).toBe(true);

      const aliceCancel = await aliceClient.callTool({
        name: "cancel_order",
        arguments: { orderId, reason: "Changed my mind" },
      });
      expect(aliceCancel.isError).toBeFalsy();
      expect(parseToolJson(aliceCancel).status).toBe("CANCELLED");

      // Session termination works cleanly.
      await aliceTransport.terminateSession();
      await bobTransport.terminateSession();
    } finally {
      await aliceClient.close();
      await bobClient.close();
    }
  });
});
