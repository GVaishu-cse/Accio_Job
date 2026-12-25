import type { FastifyInstance } from "fastify";
import {
  createDatabaseClient,
  disconnectDatabase,
  getDatasetPaths,
  loadEnv,
  seedDatabase,
  type PrismaClient,
} from "@twiggy-genie/database";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadAppConfig } from "../../src/config/env.js";
import { RemoteMcpClient } from "../../src/modules/agent/tools/mcp-client.js";
import { MANDATORY_MCP_TOOL_NAMES } from "../../src/modules/mcp/index.js";

loadEnv();

const testDbUrl = process.env.TEST_DATABASE_URL;
const describeWithMysql = testDbUrl ? describe : describe.skip;

describeWithMysql("Phase 6 Agent / Chat / Remote MCP MySQL integration tests", () => {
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
      datasetVersion: "v1.0.0-p6-it",
      skipArtifacts: true,
    });

    const config = loadAppConfig({
      NODE_ENV: "test",
      DATABASE_URL: testDbUrl,
      GEMINI_API_KEY: "",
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
      await prisma.agentUsageRecord.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.conversation.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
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

  it("propagates eval Bearer token through RemoteMcpClient, persists conversations/usage in MySQL, and enforces cross-user conversation isolation", async () => {
    const evalAlice = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
        budget: 1000,
      }),
    });
    const { token: aliceToken } = (await evalAlice.json()) as { token: string };
    const aliceMe = (await (
      await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${aliceToken}` },
      })
    ).json()) as { user: { id: string } };
    createdUserIds.push(aliceMe.user.id);

    const evalBob = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diet: "nonveg",
        allergens: [],
        city: "Mumbai",
      }),
    });
    const { token: bobToken } = (await evalBob.json()) as { token: string };
    const bobMe = (await (
      await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${bobToken}` },
      })
    ).json()) as { user: { id: string } };
    createdUserIds.push(bobMe.user.id);

    // 1. RemoteMcpClient discovers all 8 mandatory tools & invokes real search_restaurants.
    const mcpClient = new RemoteMcpClient(
      {
        serverUrl: `${baseUrl}/mcp`,
        timeoutMs: 10000,
        retryLimit: 1,
      },
      aliceToken,
    );
    try {
      const tools = await mcpClient.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(
        [...MANDATORY_MCP_TOOL_NAMES].sort(),
      );

      const searchRes = await mcpClient.callTool(
        "search_restaurants",
        { city: "Bengaluru", isOpen: true, limit: 3 },
        10000,
      );
      expect(searchRes.isError).toBe(false);
    } finally {
      await mcpClient.close();
    }

    // 2. POST /api/chat streams structured SSE error when GEMINI_API_KEY is unset AND persists conversation + usage row in MySQL!
    const chatRes = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${aliceToken}`,
      },
      body: JSON.stringify({ message: "Find vegetarian restaurants in Bengaluru" }),
    });
    expect(chatRes.status).toBe(200);
    expect(chatRes.headers.get("content-type")).toContain("text/event-stream");
    const sseText = await chatRes.text();
    expect(sseText).toContain("event: conversation");
    expect(sseText).toContain("AI_PROVIDER_NOT_CONFIGURED");

    // 3. Alice lists her conversation; Bob cannot read or delete it.
    const listAlice = (await (
      await fetch(`${baseUrl}/api/chat/conversations`, {
        headers: { Authorization: `Bearer ${aliceToken}` },
      })
    ).json()) as { data: Array<{ id: string }> };
    expect(listAlice.data).toHaveLength(1);
    const convId = listAlice.data[0]!.id;

    const bobGet = await fetch(`${baseUrl}/api/chat/conversations/${convId}`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    expect(bobGet.status).toBe(404);

    const bobDelete = await fetch(`${baseUrl}/api/chat/conversations/${convId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    expect(bobDelete.status).toBe(404);

    // Usage row recorded with null token counts (never invented!).
    const usageRow = await prisma.agentUsageRecord.findFirst({
      where: { userId: aliceMe.user.id, conversationId: convId },
    });
    expect(usageRow).not.toBeNull();
    expect(usageRow?.inputTokens).toBeNull();
    expect(usageRow?.errorCode).toBe("AI_PROVIDER_NOT_CONFIGURED");
  });
});
