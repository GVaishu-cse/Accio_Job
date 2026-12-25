import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  createDatabaseClient,
  disconnectDatabase,
  getDatasetPaths,
  loadEnv,
  seedDatabase,
  type PrismaClient,
} from "@twiggy-genie/database";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadAppConfig } from "../../src/config/env.js";
import { MANDATORY_MCP_TOOL_NAMES } from "../../src/modules/mcp/index.js";

loadEnv();

const testDbUrl = process.env.TEST_DATABASE_URL;
const describeWithMysql = testDbUrl ? describe : describe.skip;

function parseToolJson(result: unknown): Record<string, unknown> {
  const items = (result as { content?: Array<{ type: string; text: string }> }).content;
  const first = items?.[0];
  if (!first) throw new Error("Empty MCP tool content");
  return JSON.parse(first.text) as Record<string, unknown>;
}

describeWithMysql("Phase 5 MCP end-to-end MySQL integration tests", () => {
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let baseUrl: string;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    prisma = createDatabaseClient(testDbUrl);
    await prisma.$connect();

    const { originalDir } = getDatasetPaths();
    await seedDatabase({
      prisma,
      originalDir,
      datasetVersion: "v1.0.0-p5-it",
      skipArtifacts: true,
    });

    const config = loadAppConfig({
      NODE_ENV: "test",
      DATABASE_URL: testDbUrl,
      ORDER_SIMULATOR_ENABLED: "false",
      JWT_ACCESS_SECRET:
        process.env.JWT_ACCESS_SECRET ||
        "integration-access-secret-minimum-32-chars-long!",
      JWT_REFRESH_SECRET:
        process.env.JWT_REFRESH_SECRET ||
        "integration-refresh-secret-minimum-32-chars-long!",
    });

    app = await buildApp({ config, prisma });
    await app.listen({ host: "127.0.0.1", port: 0 });
    const addr = app.server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Expected TCP listener address");
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.order.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.orderConfirmation.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.cart.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await app.close();
    await disconnectDatabase(prisma);
  });

  it("connects via real StreamableHTTPClientTransport over MySQL and executes all 8 mandatory tools", async () => {
    const evalRes = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
        budget: 5000,
      }),
    });
    expect(evalRes.status).toBe(200);
    const { token } = (await evalRes.json()) as { token: string };

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const me = (await meRes.json()) as { user: { id: string } };
    createdUserIds.push(me.user.id);

    const addrRes = await fetch(`${baseUrl}/api/addresses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        label: "HOME",
        recipientName: "MCP MySQL User",
        phoneNumber: "9876543210",
        addressLine1: "100 Brigade Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        country: "India",
        latitude: 12.9716,
        longitude: 77.5946,
      }),
    });
    const addr = (await addrRes.json()) as { address: { id: string } };

    const transport = new StreamableHTTPClientTransport(
      new URL(`${baseUrl}/mcp`),
      { requestInit: { headers: { Authorization: `Bearer ${token}` } } },
    );
    const client = new Client({
      name: "twiggy-mysql-e2e-client",
      version: "1.0.0",
    });
    await client.connect(transport);

    try {
      const listed = await client.listTools();
      expect(listed.tools.map((t) => t.name).sort()).toEqual(
        [...MANDATORY_MCP_TOOL_NAMES].sort(),
      );

      // 1. search_restaurants
      const r = await client.callTool({
        name: "search_restaurants",
        arguments: { city: "Bengaluru", isOpen: true, limit: 5 },
      });
      expect(r.isError).toBeFalsy();
      expect((parseToolJson(r).restaurants as unknown[]).length).toBe(5);

      // 2. get_menu
      const m = await client.callTool({
        name: "get_menu",
        arguments: { restaurantId: "R001", vegType: "veg", allergens: ["peanut"] },
      });
      expect(m.isError).toBeFalsy();

      // 3. add_to_cart (high-value D0001 × 6 = 2058.00)
      const cAdd = await client.callTool({
        name: "add_to_cart",
        arguments: { dishId: "D0001", quantity: 6 },
      });
      expect(cAdd.isError).toBeFalsy();
      expect(parseToolJson(cAdd).subtotal).toBe("2058.00");

      // 4. view_cart
      const cView = await client.callTool({
        name: "view_cart",
        arguments: { includeDetails: true },
      });
      expect(parseToolJson(cView).itemCount).toBe(6);

      // 5. preview_order (high-value flagged!)
      const preview = await client.callTool({
        name: "preview_order",
        arguments: { addressId: addr.address.id },
      });
      const previewJson = parseToolJson(preview);
      expect(previewJson.requiresHighValueApproval).toBe(true);
      const confirmationId = previewJson.confirmationId as string;

      // 6. place_order blocked without explicit high-value approval
      const blocked = await client.callTool({
        name: "place_order",
        arguments: { confirmationId },
      });
      expect(blocked.isError).toBe(true);
      expect((parseToolJson(blocked).error as { code: string }).code).toBe(
        "ORDER_HIGH_VALUE_APPROVAL_REQUIRED",
      );

      // Approve explicitly via REST endpoint
      const approveRes = await fetch(
        `${baseUrl}/api/orders/${confirmationId}/approve-high-value`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ approved: true }),
        },
      );
      expect(approveRes.status).toBe(200);

      // Now place_order succeeds!
      const placed = await client.callTool({
        name: "place_order",
        arguments: { confirmationId },
      });
      expect(placed.isError).toBeFalsy();
      const orderId = parseToolJson(placed).orderId as string;
      expect(parseToolJson(placed).finalAmount).toBe("2058.00");

      // 7. track_order
      const tracked = await client.callTool({
        name: "track_order",
        arguments: { orderId },
      });
      expect(tracked.isError).toBeFalsy();
      expect(parseToolJson(tracked).status).toBe("PLACED");

      // 8. cancel_order
      const cancelled = await client.callTool({
        name: "cancel_order",
        arguments: { orderId, reason: "MCP E2E test cleanup" },
      });
      expect(cancelled.isError).toBeFalsy();
      expect(parseToolJson(cancelled).status).toBe("CANCELLED");

      await transport.terminateSession();
    } finally {
      await client.close();
    }
  });
});
