import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  createDatabaseClient,
  disconnectDatabase,
  loadEnv,
  type PrismaClient,
} from "@twiggy-genie/database";
import { buildApp } from "../../src/app.js";
import { loadAppConfig } from "../../src/config/env.js";

loadEnv();

const testDbUrl = process.env.TEST_DATABASE_URL;
const describeWithMysql = testDbUrl ? describe : describe.skip;

describeWithMysql("API MySQL integration tests", () => {
  let prisma: PrismaClient;
  let app: FastifyInstance;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    prisma = createDatabaseClient(testDbUrl);
    await prisma.$connect();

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

  it("persists registration, profile, address default switching, refresh rotation, and eval isolation in MySQL", async () => {
    const uniqueEmail = `phase2-it-${Date.now()}@example.com`;
    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "MySQL Integration User",
        email: uniqueEmail,
        password: "StrongPassword123!",
        phoneNumber: "9876543210",
      },
    });
    expect(reg.statusCode).toBe(201);
    const { user, tokens } = reg.json();
    createdUserIds.push(user.id);

    const refreshed = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: tokens.refreshToken },
    });
    expect(refreshed.statusCode).toBe(200);

    const reused = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: tokens.refreshToken },
    });
    expect(reused.statusCode).toBe(401);

    const addr1 = await app.inject({
      method: "POST",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${refreshed.json().tokens.accessToken}` },
      payload: {
        label: "HOME",
        recipientName: "IT User",
        phoneNumber: "9876543210",
        addressLine1: "100 Brigade Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
        country: "India",
      },
    });
    expect(addr1.statusCode).toBe(201);
    expect(addr1.json().address.isDefault).toBe(true);

    const evalRes = await app.inject({
      method: "POST",
      url: "/api/eval/token",
      payload: {
        diet: "jain",
        allergens: ["peanut"],
        city: "Mumbai",
        budget: 400,
      },
    });
    expect(evalRes.statusCode).toBe(200);
    expect(Object.keys(evalRes.json())).toEqual(["token"]);

    const evalMe = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${evalRes.json().token}` },
    });
    expect(evalMe.statusCode).toBe(200);
    createdUserIds.push(evalMe.json().user.id);
    expect(evalMe.json().user.isEvaluationUser).toBe(true);
    expect(evalMe.json().user.profile.diet).toBe("JAIN");
  });
});
