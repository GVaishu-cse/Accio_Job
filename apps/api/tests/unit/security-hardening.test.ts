import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadAppConfig } from "../../src/config/env.js";
import { CircuitBreaker } from "../../src/shared/utils/circuit-breaker.js";
import { DatasetCommerceDatabase } from "./commerce-dataset-db.js";
import {
  InMemoryConversationRepository,
  InMemoryTokenUsageRepository,
} from "./in-memory-conversation-repo.js";
import { InMemoryDatabase, TEST_ENV_OVERRIDES } from "./in-memory-db.js";
import { InMemoryOrderRepository } from "./in-memory-order-repo.js";

function makeRepos() {
  const userDb = new InMemoryDatabase();
  const commerceDb = new DatasetCommerceDatabase();
  const orderRepo = new InMemoryOrderRepository(userDb, commerceDb);
  return {
    authRepository: userDb.createAuthRepository(),
    profileRepository: userDb.createProfileRepository(),
    addressesRepository: userDb.createAddressesRepository(),
    restaurantRepository: commerceDb.createRestaurantRepository(),
    menuRepository: commerceDb.createMenuRepository(),
    cartRepository: commerceDb.createCartRepository(),
    orderRepository: orderRepo,
    conversationRepository: new InMemoryConversationRepository(),
    tokenUsageRepository: new InMemoryTokenUsageRepository(),
  };
}

function makeTestConfig(overrides: Record<string, string> = {}) {
  return loadAppConfig({
    ...TEST_ENV_OVERRIDES,
    CORS_ALLOWED_ORIGINS: "http://localhost:3000",
    RATE_LIMIT_MAX: "200",
    ORDER_SIMULATOR_ENABLED: "false",
    ...overrides,
  });
}

describe("Phase 12: Security hardening, observability & circuit breaker", () => {
  it("fails closed in production when wildcard CORS origin '*' is configured", () => {
    expect(() =>
      loadAppConfig({
        ...TEST_ENV_OVERRIDES,
        NODE_ENV: "production",
        DATABASE_URL: "mysql://u:p@localhost:3306/db",
        JWT_ACCESS_SECRET: "x".repeat(48),
        JWT_REFRESH_SECRET: "y".repeat(48),
        CORS_ALLOWED_ORIGINS: "*",
      }),
    ).toThrow(/CORS_ALLOWED_ORIGINS.*wildcard/i);
  });

  it("rejects alg:none, malformed, and wrong-secret JWTs on protected API and /mcp", async () => {
    const app = await buildApp({
      config: makeTestConfig(),
      prisma: null,
      ...makeRepos(),
    });

    const algNoneToken = [
      Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url"),
      Buffer.from('{"sub":"u1","role":"ADMIN","type":"access","isEval":false}').toString("base64url"),
      "",
    ].join(".");

    for (const token of [algNoneToken, "not-a-jwt", "eyJ.invalid.sig"]) {
      const apiRes = await app.inject({
        method: "GET",
        url: "/api/notifications",
        headers: { authorization: `Bearer ${token}` },
      });
      expect(apiRes.statusCode).toBe(401);

      const mcpRes = await app.inject({
        method: "POST",
        url: "/mcp",
        headers: { authorization: `Bearer ${token}` },
        payload: { jsonrpc: "2.0", id: 1, method: "tools/list" },
      });
      expect(mcpRes.statusCode).toBe(401);
    }

    await app.close();
  });

  it("propagates correlation IDs, security headers, CORS restrictions, and serves /metrics", async () => {
    const app = await buildApp({
      config: makeTestConfig(),
      prisma: null,
      ...makeRepos(),
    });

    const health = await app.inject({
      method: "GET",
      url: "/health",
      headers: {
        origin: "https://evil.example.com",
        "x-correlation-id": "corr-test-123",
      },
    });
    expect(health.statusCode).toBe(200);
    expect(health.headers["x-correlation-id"]).toBe("corr-test-123");
    expect(health.headers["x-request-id"]).toBeDefined();
    expect(health.headers["x-content-type-options"]).toBe("nosniff");
    expect(health.headers["referrer-policy"]).toBe("no-referrer");
    expect(health.headers["access-control-allow-origin"]).toBeUndefined();

    const metricsRes = await app.inject({ method: "GET", url: "/metrics" });
    expect(metricsRes.statusCode).toBe(200);
    const body = metricsRes.json() as {
      requestsTotal: number;
      latencyMs: { p95: number };
      memoryMb: { rss: number };
    };
    expect(body.requestsTotal).toBeGreaterThanOrEqual(1);
    expect(typeof body.latencyMs.p95).toBe("number");
    expect(body.memoryMb.rss).toBeGreaterThan(0);

    await app.close();
  });

  it("enforces rate limiting with HTTP 429 and Retry-After header", async () => {
    const app = await buildApp({
      config: makeTestConfig({ RATE_LIMIT_MAX: "2", RATE_LIMIT_WINDOW_MS: "60000" }),
      prisma: null,
      ...makeRepos(),
    });

    const r1 = await app.inject({ method: "GET", url: "/health" });
    const r2 = await app.inject({ method: "GET", url: "/health" });
    const r3 = await app.inject({ method: "GET", url: "/health" });
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(r3.statusCode).toBe(429);
    expect(r3.headers["retry-after"]).toBeDefined();

    await app.close();
  });

  it("transitions CircuitBreaker cleanly across CLOSED -> OPEN -> HALF_OPEN -> CLOSED", async () => {
    const breaker = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 1000 });
    expect(breaker.getState(0)).toBe("CLOSED");

    await expect(
      breaker.execute(async () => {
        throw new Error("boom");
      }, 100),
    ).rejects.toThrow("boom");
    expect(breaker.getState(100)).toBe("CLOSED");

    await expect(
      breaker.execute(async () => {
        throw new Error("boom2");
      }, 200),
    ).rejects.toThrow("boom2");
    expect(breaker.getState(200)).toBe("OPEN");

    await expect(
      breaker.execute(async () => "should-not-run", 500),
    ).rejects.toThrow(/CIRCUIT_OPEN/);

    expect(breaker.getState(1300)).toBe("HALF_OPEN");
    const recovered = await breaker.execute(async () => "ok", 1300);
    expect(recovered).toBe("ok");
    expect(breaker.getState(1300)).toBe("CLOSED");
  });
});
