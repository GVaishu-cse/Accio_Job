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

describeWithMysql("Phase 3 Commerce MySQL integration tests", () => {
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
      datasetVersion: "v1.0.0-p3-it",
      skipArtifacts: true,
    });

    const config = loadAppConfig({
      NODE_ENV: "test",
      DATABASE_URL: testDbUrl,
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
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await app.close();
    await disconnectDatabase(prisma);
  });

  it("queries real MySQL restaurants/menus and executes concurrent cart operations safely", async () => {
    const restaurants = await app.inject({
      method: "GET",
      url: "/api/restaurants?city=Bengaluru&limit=20",
    });
    expect(restaurants.statusCode).toBe(200);
    expect(restaurants.json().meta.total).toBe(20);

    const evalRes = await app.inject({
      method: "POST",
      url: "/api/eval/token",
      payload: {
        diet: "veg",
        allergens: ["peanut"],
        city: "Bengaluru",
        budget: 1000,
      },
    });
    const token = evalRes.json().token as string;
    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${token}` },
    });
    createdUserIds.push(me.json().user.id as string);

    // Concurrent add-item calls must result in exactly ONE active cart with quantity 3.
    await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0001", quantity: 1 },
      }),
      app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0001", quantity: 1 },
      }),
      app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0001", quantity: 1 },
      }),
    ]);

    const cart = await app.inject({
      method: "GET",
      url: "/api/cart",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(cart.statusCode).toBe(200);
    expect(cart.json().data.items).toHaveLength(1);
    expect(cart.json().data.items[0].quantity).toBe(3);
    expect(cart.json().data.subtotal).toBe("1029.00");

    // Peanut dish D0010 must be rejected.
    const blocked = await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${token}` },
      payload: { dishId: "D0010", quantity: 1 },
    });
    expect(blocked.statusCode).toBe(422);
    expect(blocked.json().error.code).toBe("DISH_ALLERGEN_RESTRICTION");
  });
});
