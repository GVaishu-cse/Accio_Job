import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { loadAppConfig } from "../../src/config/env.js";
import { DatasetCommerceDatabase } from "./commerce-dataset-db.js";
import { InMemoryDatabase, TEST_ENV_OVERRIDES } from "./in-memory-db.js";
import { InMemoryOrderRepository } from "./in-memory-order-repo.js";
import {
  InMemoryConversationRepository,
  InMemoryTokenUsageRepository,
} from "./in-memory-conversation-repo.js";

describe("Authentication & JWT security", () => {
  let db: InMemoryDatabase;
  let commerceDb: DatasetCommerceDatabase;
  let app: FastifyInstance;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    commerceDb = new DatasetCommerceDatabase();
    app = await buildApp({
      config: loadAppConfig(TEST_ENV_OVERRIDES),
      prisma: null,
      authRepository: db.createAuthRepository(),
      profileRepository: db.createProfileRepository(),
      addressesRepository: db.createAddressesRepository(),
      restaurantRepository: commerceDb.createRestaurantRepository(),
      menuRepository: commerceDb.createMenuRepository(),
      cartRepository: commerceDb.createCartRepository(),
      orderRepository: new InMemoryOrderRepository(db, commerceDb),
      conversationRepository: new InMemoryConversationRepository(),
      tokenUsageRepository: new InMemoryTokenUsageRepository(),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  it("registers a user with Argon2id hash, normalized email, default profile, HttpOnly cookie, and safe payload", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "Test User",
        email: "  Test@Example.COM ",
        password: "StrongPassword123!",
        phoneNumber: "9876543210",
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.user.email).toBe("test@example.com");
    expect(body.user.passwordHash).toBeUndefined();
    expect(body.user.profile.diet).toBe("VEG");
    expect(body.tokens.accessToken).toBeTruthy();
    expect(body.tokens.refreshToken).toBeTruthy();

    const stored = [...db.users.values()][0];
    expect(stored?.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(stored?.passwordHash).not.toContain("StrongPassword123!");

    // Only hashed refresh token is persisted.
    const storedToken = [...db.refreshTokensByHash.values()][0];
    expect(storedToken?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedToken?.tokenHash).not.toBe(body.tokens.refreshToken);

    const setCookie = res.headers["set-cookie"];
    expect(String(setCookie)).toContain("HttpOnly");
    expect(String(setCookie)).toContain("twiggy_refresh_token=");
  });

  it("rejects duplicate email, invalid email, and weak password", async () => {
    await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "User One",
        email: "dup@example.com",
        password: "StrongPassword123!",
      },
    });

    const dup = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "User Two",
        email: "DUP@example.com",
        password: "StrongPassword123!",
      },
    });
    expect(dup.statusCode).toBe(409);

    const badEmail = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "Bad Email",
        email: "not-an-email",
        password: "StrongPassword123!",
      },
    });
    expect(badEmail.statusCode).toBe(400);

    const weakPw = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "Weak Password",
        email: "weak@example.com",
        password: "password",
      },
    });
    expect(weakPw.statusCode).toBe(400);
  });

  it("handles login, wrong password (generic message), and inactive account rejection", async () => {
    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "Login User",
        email: "login@example.com",
        password: "StrongPassword123!",
      },
    });
    const userId = reg.json().user.id as string;

    const ok = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "login@example.com", password: "StrongPassword123!" },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().user.lastLoginAt).not.toBeNull();

    const wrongPw = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "login@example.com", password: "WrongPassword123!" },
    });
    const unknownUser = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "nobody@example.com", password: "WrongPassword123!" },
    });
    expect(wrongPw.statusCode).toBe(401);
    expect(unknownUser.statusCode).toBe(401);
    expect(wrongPw.json().error.message).toBe(unknownUser.json().error.message);

    // Deactivate user and verify login is blocked.
    const user = db.users.get(userId);
    if (user) user.isActive = false;
    const inactive = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "login@example.com", password: "StrongPassword123!" },
    });
    expect(inactive.statusCode).toBe(401);
  });

  it("rejects missing Bearer token, invalid signature, and expired access token", async () => {
    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "JWT User",
        email: "jwt@example.com",
        password: "StrongPassword123!",
      },
    });
    const userId = reg.json().user.id as string;

    const missing = await app.inject({ method: "GET", url: "/api/auth/me" });
    expect(missing.statusCode).toBe(401);

    const forgedToken = await new SignJWT({
      role: "USER",
      isEval: false,
      type: "access",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuer(TEST_ENV_OVERRIDES.JWT_ISSUER)
      .setAudience(TEST_ENV_OVERRIDES.JWT_AUDIENCE)
      .setJti("forged-jti")
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode("wrong-secret-key-that-is-32-chars-long!"));

    const forged = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${forgedToken}` },
    });
    expect(forged.statusCode).toBe(401);

    const expiredToken = await new SignJWT({
      role: "USER",
      isEval: false,
      type: "access",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuer(TEST_ENV_OVERRIDES.JWT_ISSUER)
      .setAudience(TEST_ENV_OVERRIDES.JWT_AUDIENCE)
      .setJti("expired-jti")
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(TEST_ENV_OVERRIDES.JWT_ACCESS_SECRET));

    const expired = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${expiredToken}` },
    });
    expect(expired.statusCode).toBe(401);
    expect(expired.json().error.code).toBe("TOKEN_EXPIRED");

    const valid = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${reg.json().tokens.accessToken}` },
    });
    expect(valid.statusCode).toBe(200);
    expect(valid.json().user.id).toBe(userId);
    expect(valid.json().user.passwordHash).toBeUndefined();
  });

  it("rotates refresh tokens atomically, revokes session family on reuse, and supports logout", async () => {
    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "Refresh User",
        email: "refresh@example.com",
        password: "StrongPassword123!",
      },
    });
    const r1 = reg.json().tokens.refreshToken as string;

    // Wait >1s or rely on distinct JTI for rotated refresh token.
    const refreshRes = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: r1 },
    });
    expect(refreshRes.statusCode).toBe(200);
    const r2 = refreshRes.json().tokens.refreshToken as string;
    expect(r2).not.toBe(r1);

    // Reusing r1 must fail with TOKEN_REUSED and revoke r2 too!
    const reuseRes = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: r1 },
    });
    expect(reuseRes.statusCode).toBe(401);
    expect(reuseRes.json().error.code).toBe("TOKEN_REUSED");

    const r2AfterReuse = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: r2 },
    });
    expect(r2AfterReuse.statusCode).toBe(401);

    // Fresh login + logout invalidates session.
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "refresh@example.com", password: "StrongPassword123!" },
    });
    const r3 = login.json().tokens.refreshToken as string;

    const logout = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      payload: { refreshToken: r3 },
    });
    expect(logout.statusCode).toBe(200);
    expect(logout.json()).toEqual({ success: true });

    const afterLogout = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: r3 },
    });
    expect(afterLogout.statusCode).toBe(401);
  });

  it("enforces CSRF origin check for cookie-based refresh", async () => {
    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        fullName: "Cookie User",
        email: "cookie@example.com",
        password: "StrongPassword123!",
      },
    });
    const cookieToken = reg.json().tokens.refreshToken as string;

    const evilOrigin = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: {
        cookie: `twiggy_refresh_token=${cookieToken}`,
        origin: "https://evil.example.com",
      },
    });
    expect(evilOrigin.statusCode).toBe(403);
  });
});
