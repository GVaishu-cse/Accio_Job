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

async function registerUser(
  app: FastifyInstance,
  email: string,
): Promise<{ userId: string; accessToken: string }> {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: {
      fullName: `User ${email}`,
      email,
      password: "StrongPassword123!",
    },
  });
  const body = res.json();
  return {
    userId: body.user.id as string,
    accessToken: body.tokens.accessToken as string,
  };
}

describe("Profile, Addresses, and Evaluation Token APIs", () => {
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

  it("retrieves and updates profile with normalized allergens while rejecting invalid/unauthorized fields", async () => {
    const { accessToken } = await registerUser(app, "profile@example.com");

    const initial = await app.inject({
      method: "GET",
      url: "/api/profile",
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(initial.statusCode).toBe(200);
    expect(initial.json().profile.diet).toBe("VEG");

    const updated = await app.inject({
      method: "PATCH",
      url: "/api/profile",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        diet: "JAIN",
        allergens: ["Peanut", "  DAIRY ", "peanut"],
        preferredCity: "Bengaluru",
        budget: 450.5,
        spicePreference: 2,
      },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().profile).toMatchObject({
      diet: "JAIN",
      allergens: ["peanut", "dairy"],
      preferredCity: "Bengaluru",
      budget: 450.5,
      spicePreference: 2,
    });

    const badDiet = await app.inject({
      method: "PATCH",
      url: "/api/profile",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { diet: "KETO" },
    });
    expect(badDiet.statusCode).toBe(400);

    const badBudget = await app.inject({
      method: "PATCH",
      url: "/api/profile",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { budget: -100 },
    });
    expect(badBudget.statusCode).toBe(400);

    const roleEscalation = await app.inject({
      method: "PATCH",
      url: "/api/profile",
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { role: "ADMIN" },
    });
    expect(roleEscalation.statusCode).toBe(400);
  });

  it("manages addresses with single-default invariant, safe deletion, and strict cross-user isolation", async () => {
    const alice = await registerUser(app, "alice@example.com");
    const bob = await registerUser(app, "bob@example.com");

    const create1 = await app.inject({
      method: "POST",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${alice.accessToken}` },
      payload: {
        label: "HOME",
        recipientName: "Alice",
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
    expect(create1.statusCode).toBe(201);
    const addr1Id = create1.json().address.id as string;
    expect(create1.json().address.isDefault).toBe(true);

    const create2 = await app.inject({
      method: "POST",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${alice.accessToken}` },
      payload: {
        label: "WORK",
        recipientName: "Alice Office",
        phoneNumber: "+919876543210",
        addressLine1: "45 Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560038",
        country: "India",
        isDefault: true,
      },
    });
    expect(create2.statusCode).toBe(201);
    const addr2Id = create2.json().address.id as string;

    const listAlice = await app.inject({
      method: "GET",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    const defaults = (listAlice.json().addresses as Array<{ isDefault: boolean }>).filter(
      (a) => a.isDefault,
    );
    expect(defaults).toHaveLength(1);

    // Explicit PATCH /default switches back to addr1.
    const setDefault = await app.inject({
      method: "PATCH",
      url: `/api/addresses/${addr1Id}/default`,
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    expect(setDefault.statusCode).toBe(200);
    expect(setDefault.json().address.isDefault).toBe(true);

    // Cross-user access must be denied (404 so resource existence isn't leaked).
    const bobGet = await app.inject({
      method: "GET",
      url: `/api/addresses/${addr1Id}`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    const bobPatch = await app.inject({
      method: "PATCH",
      url: `/api/addresses/${addr1Id}`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
      payload: { city: "Mumbai" },
    });
    const bobDelete = await app.inject({
      method: "DELETE",
      url: `/api/addresses/${addr1Id}`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    expect(bobGet.statusCode).toBe(404);
    expect(bobPatch.statusCode).toBe(404);
    expect(bobDelete.statusCode).toBe(404);

    // Deleting default address promotes remaining address safely.
    const del = await app.inject({
      method: "DELETE",
      url: `/api/addresses/${addr1Id}`,
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    expect(del.statusCode).toBe(200);

    const remaining = await app.inject({
      method: "GET",
      url: `/api/addresses/${addr2Id}`,
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    expect(remaining.statusCode).toBe(200);
    expect(remaining.json().address.isDefault).toBe(true);

    // Rejects invalid Indian postal code.
    const badPin = await app.inject({
      method: "POST",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${alice.accessToken}` },
      payload: {
        label: "OTHER",
        recipientName: "Alice",
        phoneNumber: "9876543210",
        addressLine1: "Invalid PIN",
        city: "Pune",
        state: "Maharashtra",
        postalCode: "0001",
        country: "India",
      },
    });
    expect(badPin.statusCode).toBe(400);
  });

  it("issues exact { token } response for all four diets with isolated fresh users", async () => {
    const diets = [
      { input: "veg", expected: "VEG" },
      { input: "jain", expected: "JAIN" },
      { input: "eggetarian", expected: "EGGETARIAN" },
      { input: "nonveg", expected: "NONVEG" },
    ] as const;

    const issuedIds = new Set<string>();

    for (const d of diets) {
      const res = await app.inject({
        method: "POST",
        url: "/api/eval/token",
        payload: {
          diet: d.input,
          allergens: ["Peanut", "SHELLFISH"],
          city: "Bengaluru",
          budget: 500,
        },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json() as Record<string, unknown>;
      // Exact response contract: ONLY { token }.
      expect(Object.keys(body)).toEqual(["token"]);
      expect(typeof body.token).toBe("string");

      const token = body.token as string;
      const me = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: { authorization: `Bearer ${token}` },
      });
      expect(me.statusCode).toBe(200);
      const user = me.json().user;
      expect(user.isEvaluationUser).toBe(true);
      expect(user.profile).toMatchObject({
        diet: d.expected,
        allergens: ["peanut", "shellfish"],
        preferredCity: "Bengaluru",
        budget: 500,
      });
      expect(issuedIds.has(user.id)).toBe(false);
      issuedIds.add(user.id);
    }

    expect(issuedIds.size).toBe(4);

    // Invalid diet and unexpected fields are rejected.
    const badDiet = await app.inject({
      method: "POST",
      url: "/api/eval/token",
      payload: { diet: "paleo", allergens: [], city: "Delhi" },
    });
    expect(badDiet.statusCode).toBe(400);

    const extraField = await app.inject({
      method: "POST",
      url: "/api/eval/token",
      payload: { diet: "veg", allergens: [], city: "Delhi", role: "ADMIN" },
    });
    expect(extraField.statusCode).toBe(400);
  });

  it("isolates evaluation users from normal users and from each other", async () => {
    const normal = await registerUser(app, "normal@example.com");
    const addrRes = await app.inject({
      method: "POST",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${normal.accessToken}` },
      payload: {
        label: "HOME",
        recipientName: "Normal User",
        phoneNumber: "9876543210",
        addressLine1: "Normal Street 1",
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400001",
        country: "India",
      },
    });
    const normalAddressId = addrRes.json().address.id as string;

    const eval1 = await app.inject({
      method: "POST",
      url: "/api/eval/token",
      payload: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 },
    });
    const eval2 = await app.inject({
      method: "POST",
      url: "/api/eval/token",
      payload: { diet: "nonveg", allergens: [], city: "Delhi", budget: 900 },
    });

    const eval1Token = eval1.json().token as string;
    const eval2Token = eval2.json().token as string;

    // Evaluation user cannot read or list normal user's addresses.
    const evalGetNormal = await app.inject({
      method: "GET",
      url: `/api/addresses/${normalAddressId}`,
      headers: { authorization: `Bearer ${eval1Token}` },
    });
    expect(evalGetNormal.statusCode).toBe(404);

    const evalList = await app.inject({
      method: "GET",
      url: "/api/addresses",
      headers: { authorization: `Bearer ${eval1Token}` },
    });
    expect(evalList.json().addresses).toEqual([]);

    // Evaluation users have completely distinct profiles.
    const p1 = await app.inject({
      method: "GET",
      url: "/api/profile",
      headers: { authorization: `Bearer ${eval1Token}` },
    });
    const p2 = await app.inject({
      method: "GET",
      url: "/api/profile",
      headers: { authorization: `Bearer ${eval2Token}` },
    });
    expect(p1.json().profile.userId).not.toBe(p2.json().profile.userId);
    expect(p1.json().profile.diet).toBe("VEG");
    expect(p2.json().profile.diet).toBe("NONVEG");
  });

  it("exposes OpenAPI specification at /docs/json when Swagger is enabled", async () => {
    const spec = await app.inject({ method: "GET", url: "/docs/json" });
    expect(spec.statusCode).toBe(200);
    const paths = Object.keys(spec.json().paths);
    expect(paths).toContain("/api/auth/register");
    expect(paths).toContain("/api/auth/login");
    expect(paths).toContain("/api/auth/refresh");
    expect(paths).toContain("/api/auth/logout");
    expect(paths).toContain("/api/auth/me");
    expect(paths).toContain("/api/profile");
    expect(paths).toContain("/api/addresses");
    expect(paths).toContain("/api/eval/token");
  });
});
