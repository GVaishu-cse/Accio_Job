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

loadEnv();

const testDbUrl = process.env.TEST_DATABASE_URL;
const describeWithMysql = testDbUrl ? describe : describe.skip;

describeWithMysql("Phase 4 Orders MySQL integration tests", () => {
  let prisma: PrismaClient;
  let app: FastifyInstance;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    prisma = createDatabaseClient(testDbUrl);
    await prisma.$connect();

    const { originalDir } = getDatasetPaths();
    await seedDatabase({
      prisma,
      originalDir,
      datasetVersion: "v1.0.0-p4-it",
      skipArtifacts: true,
    });

    const config = loadAppConfig({
      NODE_ENV: "test",
      DATABASE_URL: testDbUrl,
      ORDER_SIMULATOR_ENABLED: "true",
      ORDER_SIMULATOR_ACCEPT_DELAY_SECONDS: "0",
      ORDER_SIMULATOR_PREPARING_DELAY_SECONDS: "0",
      ORDER_SIMULATOR_OUT_FOR_DELIVERY_DELAY_SECONDS: "0",
      ORDER_SIMULATOR_DELIVERY_DELAY_SECONDS: "0",
      JWT_ACCESS_SECRET:
        process.env.JWT_ACCESS_SECRET ||
        "integration-access-secret-minimum-32-chars-long!",
      JWT_REFRESH_SECRET:
        process.env.JWT_REFRESH_SECRET ||
        "integration-refresh-secret-minimum-32-chars-long!",
    });

    app = await buildApp({ config, prisma });
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      // Delete in FK-safe order (orders & confirmations RESTRICT address/cart deletion).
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

  it("executes atomic preview, high-value approval, concurrent single-order placement, and full simulator lifecycle on MySQL", async () => {
    const evalRes = await app.inject({
      method: "POST",
      url: "/api/eval/token",
      payload: {
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 5000,
      },
    });
    const token = evalRes.json().token as string;
    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${token}` },
    });
    createdUserIds.push(me.json().user.id as string);

    const addrRes = await app.inject({
      method: "POST",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        label: "HOME",
        recipientName: "IT Order User",
        phoneNumber: "9876543210",
        addressLine1: "100 Brigade Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        country: "India",
        latitude: 12.9716,
        longitude: 77.5946,
      },
    });
    const addressId = addrRes.json().address.id as string;

    await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${token}` },
      payload: { dishId: "D0001", quantity: 6 },
    });

    const preview = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${token}` },
      payload: { addressId },
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.json().data.requiresHighValueApproval).toBe(true);
    const confirmationId = preview.json().data.confirmationId as string;

    await app.inject({
      method: "POST",
      url: `/api/orders/${confirmationId}/approve-high-value`,
      headers: { authorization: `Bearer ${token}` },
      payload: { approved: true },
    });

    const [p1, p2] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/orders/place",
        headers: { authorization: `Bearer ${token}` },
        payload: { confirmationId },
      }),
      app.inject({
        method: "POST",
        url: "/api/orders/place",
        headers: { authorization: `Bearer ${token}` },
        payload: { confirmationId },
      }),
    ]);

    expect([p1.statusCode, p2.statusCode].sort()).toEqual([201, 409]);
    const orderId = (p1.statusCode === 201 ? p1 : p2).json().data.id as string;

    // Advance simulator deterministically with a monotonically advancing clock
    // (MySQL DATETIME(0) has 1-second resolution).
    const baseTime = Date.now();
    for (let i = 1; i <= 4; i += 1) {
      await app.deliverySimulatorService.tick(new Date(baseTime + i * 60_000));
    }

    const tracked = await app.inject({
      method: "GET",
      url: `/api/orders/${orderId}/track`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(tracked.statusCode).toBe(200);
    expect(tracked.json().data.status).toBe("DELIVERED");
  });
});
