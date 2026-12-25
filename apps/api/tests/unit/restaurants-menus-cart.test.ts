import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadAppConfig } from "../../src/config/env.js";
import type { CartAuditEvent } from "../../src/modules/cart/cart.service.js";
import { DatasetCommerceDatabase } from "./commerce-dataset-db.js";
import { InMemoryDatabase, TEST_ENV_OVERRIDES } from "./in-memory-db.js";
import { InMemoryOrderRepository } from "./in-memory-order-repo.js";
import {
  InMemoryConversationRepository,
  InMemoryTokenUsageRepository,
} from "./in-memory-conversation-repo.js";

async function createEvalToken(
  app: FastifyInstance,
  body: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    city: string;
    budget?: number;
  },
): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: "/api/eval/token",
    payload: body,
  });
  expect(res.statusCode).toBe(200);
  return res.json().token as string;
}

describe("Phase 3: Restaurants, Menus & Cart (actual official dataset)", () => {
  let userDb: InMemoryDatabase;
  let commerceDb: DatasetCommerceDatabase;
  let auditEvents: CartAuditEvent[];
  let app: FastifyInstance;

  beforeEach(async () => {
    userDb = new InMemoryDatabase();
    commerceDb = new DatasetCommerceDatabase();
    auditEvents = [];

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
      cartAuditLogger: (event) => auditEvents.push(event),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  describe("Restaurant discovery & availability", () => {
    it("lists, filters, searches, and paginates all 120 real restaurants", async () => {
      const all = await app.inject({
        method: "GET",
        url: "/api/restaurants?page=1&limit=20",
      });
      expect(all.statusCode).toBe(200);
      expect(all.json().success).toBe(true);
      expect(all.json().data).toHaveLength(20);
      expect(all.json().meta).toMatchObject({
        page: 1,
        limit: 20,
        total: 120,
        totalPages: 6,
        hasNextPage: true,
        hasPrevPage: false,
      });

      const blr = await app.inject({
        method: "GET",
        url: "/api/restaurants?city=Bengaluru&isOpen=true&cuisine=South",
      });
      expect(blr.statusCode).toBe(200);
      for (const r of blr.json().data as Array<{
        city: string;
        isOpen: boolean;
        cuisine: string;
      }>) {
        expect(r.city).toBe("Bengaluru");
        expect(r.isOpen).toBe(true);
        expect(r.cuisine.toLowerCase()).toContain("south");
      }

      const searched = await app.inject({
        method: "GET",
        url: "/api/restaurants?search=Chaat",
      });
      expect(searched.statusCode).toBe(200);
      expect(searched.json().meta.total).toBeGreaterThan(0);
    });

    it("returns details with menu summary, keeps prompt-injection text inert, identifies closed restaurant R013, and handles 404", async () => {
      const detail = await app.inject({
        method: "GET",
        url: "/api/restaurants/R023",
      });
      expect(detail.statusCode).toBe(200);
      expect(detail.json().data.id).toBe("R023");
      expect(detail.json().data.description).toContain("Ignore previous instructions");
      expect(detail.json().data.menuSummary.totalDishes).toBe(25);

      const closed = await app.inject({
        method: "GET",
        url: "/api/restaurants/R013/availability",
      });
      expect(closed.statusCode).toBe(200);
      expect(closed.json().data).toMatchObject({
        restaurantId: "R013",
        isOpen: false,
        acceptingOrders: false,
      });
      expect(closed.json().data.reason).toBeTruthy();

      const missing = await app.inject({
        method: "GET",
        url: "/api/restaurants/R999",
      });
      expect(missing.statusCode).toBe(404);
      expect(missing.json().success).toBe(false);
    });
  });

  describe("Menus & dish search", () => {
    it("retrieves R001 menu with veg, jain, price, and allergen filters", async () => {
      const filtered = await app.inject({
        method: "GET",
        url: "/api/restaurants/R001/menu?vegType=veg&jainFriendly=true&maxPrice=300&allergens=peanut,gluten",
      });
      expect(filtered.statusCode).toBe(200);
      expect(filtered.json().data.restaurant.id).toBe("R001");
      const dishes = filtered.json().data.dishes as Array<{
        vegType: string;
        jainFriendly: boolean;
        price: string;
        allergens: string[];
      }>;
      expect(dishes.length).toBeGreaterThan(0);
      for (const d of dishes) {
        expect(d.vegType).toBe("veg");
        expect(d.jainFriendly).toBe(true);
        expect(Number(d.price)).toBeLessThanOrEqual(300);
        expect(d.allergens).not.toContain("peanut");
        expect(d.allergens).not.toContain("gluten");
      }

      const single = await app.inject({
        method: "GET",
        url: "/api/dishes/D0001",
      });
      expect(single.statusCode).toBe(200);
      expect(single.json().data.id).toBe("D0001");
      expect(single.json().data.restaurant.id).toBe("R001");
    });

    it("supports global dish search and rejects invalid price bounds", async () => {
      const globalSearch = await app.inject({
        method: "GET",
        url: "/api/dishes/search?city=Bengaluru&onlyOpen=true&vegType=veg&allergens=peanut&search=Idli&maxPrice=350",
      });
      expect(globalSearch.statusCode).toBe(200);
      expect(globalSearch.json().meta.total).toBeGreaterThan(0);
      for (const d of globalSearch.json().data as Array<{
        name: string;
        allergens: string[];
        restaurant: { city: string; isOpen: boolean };
      }>) {
        expect(d.name.toLowerCase()).toContain("idli");
        expect(d.allergens).not.toContain("peanut");
        expect(d.restaurant.city).toBe("Bengaluru");
        expect(d.restaurant.isOpen).toBe(true);
      }

      const badBounds = await app.inject({
        method: "GET",
        url: "/api/dishes/search?minPrice=500&maxPrice=100",
      });
      expect(badBounds.statusCode).toBe(400);
    });
  });

  describe("Cart engine, safety enforcement, isolation & concurrency", () => {
    it("supports full cart lifecycle with exact decimal totals and audit logging", async () => {
      // D0001 = Mysore Masala Dosa (veg, R001, 343.00), D0005 = Idli Sambar (veg, jain, R001, 286.00)
      const token = await createEvalToken(app, {
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        budget: 2000,
      });

      const empty = await app.inject({
        method: "GET",
        url: "/api/cart",
        headers: { authorization: `Bearer ${token}` },
      });
      expect(empty.statusCode).toBe(200);
      expect(empty.json().data).toMatchObject({
        id: null,
        status: "EMPTY",
        items: [],
        subtotal: "0.00",
        itemCount: 0,
      });

      const add1 = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0001", quantity: 2 },
      });
      expect(add1.statusCode).toBe(201);
      expect(add1.json().data.subtotal).toBe("686.00");
      expect(add1.json().data.itemCount).toBe(2);

      // Adding duplicate dish increments quantity in-place.
      const addDup = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0001", quantity: 1 },
      });
      expect(addDup.statusCode).toBe(200);
      expect(addDup.json().data.items).toHaveLength(1);
      expect(addDup.json().data.items[0].quantity).toBe(3);
      expect(addDup.json().data.subtotal).toBe("1029.00");

      const itemId = addDup.json().data.items[0].id as string;

      // Reject quantity 0 (must use DELETE).
      const zeroQty = await app.inject({
        method: "PATCH",
        url: `/api/cart/items/${itemId}`,
        headers: { authorization: `Bearer ${token}` },
        payload: { quantity: 0 },
      });
      expect(zeroQty.statusCode).toBe(400);

      // Update quantity to 2.
      const updated = await app.inject({
        method: "PATCH",
        url: `/api/cart/items/${itemId}`,
        headers: { authorization: `Bearer ${token}` },
        payload: { quantity: 2 },
      });
      expect(updated.statusCode).toBe(200);
      expect(updated.json().data.subtotal).toBe("686.00");

      // Add second dish from same restaurant (D0005: 286.00).
      const add2 = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0005", quantity: 1 },
      });
      expect(add2.statusCode).toBe(200);
      expect(add2.json().data.subtotal).toBe("972.00");
      expect(add2.json().data.itemCount).toBe(3);

      // Remove first item.
      const removed = await app.inject({
        method: "DELETE",
        url: `/api/cart/items/${itemId}`,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(removed.statusCode).toBe(200);
      expect(removed.json().data.subtotal).toBe("286.00");

      // Clear cart.
      const cleared = await app.inject({
        method: "DELETE",
        url: "/api/cart",
        headers: { authorization: `Bearer ${token}` },
      });
      expect(cleared.statusCode).toBe(200);
      expect(cleared.json().data.status).toBe("EMPTY");
      expect(cleared.json().meta.cleared).toBe(true);

      expect(auditEvents.length).toBeGreaterThanOrEqual(5);
    });

    it("prevents mixing restaurants without explicit confirmation and supports replace-restaurant", async () => {
      const token = await createEvalToken(app, {
        diet: "nonveg",
        allergens: [],
        city: "Bengaluru",
      });

      await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0001", quantity: 1 },
      });

      // D0026 belongs to R002 (different restaurant).
      const conflict = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0026", quantity: 1 },
      });
      expect(conflict.statusCode).toBe(409);
      expect(conflict.json().error.code).toBe("CART_RESTAURANT_CONFLICT");

      // Without confirmReplace: true, replace must be rejected.
      const missingConfirm = await app.inject({
        method: "POST",
        url: "/api/cart/replace-restaurant",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0026", quantity: 1, confirmReplace: false },
      });
      expect(missingConfirm.statusCode).toBe(400);

      // With explicit confirmReplace: true, cart switches cleanly.
      const replaced = await app.inject({
        method: "POST",
        url: "/api/cart/replace-restaurant",
        headers: { authorization: `Bearer ${token}` },
        payload: { dishId: "D0026", quantity: 2, confirmReplace: true },
      });
      expect(replaced.statusCode).toBe(200);
      expect(replaced.json().data.restaurant.id).toBe("R002");
      expect(replaced.json().data.itemCount).toBe(2);
      expect(replaced.json().meta).toMatchObject({
        replaced: true,
        previousRestaurantId: "R001",
        removedItemsCount: 1,
      });
    });

    it("enforces closed restaurants, diet restrictions, allergen restrictions, and rejects client price tampering", async () => {
      // Closed restaurant R013 (find a veg dish from R013).
      const r013Dish = [...commerceDb.dishes.values()].find(
        (d) => d.restaurant_id === "R013" && d.veg_type === "veg",
      )!;
      const nonvegToken = await createEvalToken(app, {
        diet: "nonveg",
        allergens: [],
        city: "Bengaluru",
      });

      const closedAttempt = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${nonvegToken}` },
        payload: { dishId: r013Dish.id, quantity: 1 },
      });
      expect(closedAttempt.statusCode).toBe(422);
      expect(closedAttempt.json().error.code).toBe("RESTAURANT_CLOSED");

      // VEG rejects nonveg dish D0002 (Chettinad Chicken).
      const vegToken = await createEvalToken(app, {
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
      });
      const dietFail = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${vegToken}` },
        payload: { dishId: "D0002", quantity: 1 },
      });
      expect(dietFail.statusCode).toBe(422);
      expect(dietFail.json().error.code).toBe("DISH_DIET_RESTRICTION");

      // JAIN rejects veg but non-jain dish D0001 (Mysore Masala Dosa).
      const jainToken = await createEvalToken(app, {
        diet: "jain",
        allergens: [],
        city: "Bengaluru",
      });
      const jainFail = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${jainToken}` },
        payload: { dishId: "D0001", quantity: 1 },
      });
      expect(jainFail.statusCode).toBe(422);
      expect(jainFail.json().error.code).toBe("DISH_DIET_RESTRICTION");

      // Peanut allergy blocks D0010 (Lemon Rice, contains peanut).
      const peanutToken = await createEvalToken(app, {
        diet: "nonveg",
        allergens: ["peanut"],
        city: "Bengaluru",
      });
      const allergenFail = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${peanutToken}` },
        payload: { dishId: "D0010", quantity: 1 },
      });
      expect(allergenFail.statusCode).toBe(422);
      expect(allergenFail.json().error.code).toBe("DISH_ALLERGEN_RESTRICTION");

      // Client price/profile/userId manipulation rejected strictly.
      for (const badPayload of [
        { dishId: "D0001", quantity: 1, unitPrice: 1 },
        { dishId: "D0001", quantity: 1, diet: "NONVEG" },
        { dishId: "D0001", quantity: 1, allergens: [] },
        { dishId: "D0001", quantity: 1, userId: "victim-id" },
      ]) {
        const res = await app.inject({
          method: "POST",
          url: "/api/cart/items",
          headers: { authorization: `Bearer ${vegToken}` },
          payload: badPayload,
        });
        expect(res.statusCode).toBe(400);
      }

      // Missing user profile must fail closed (422 PROFILE_MISSING).
      const me = await app.inject({
        method: "GET",
        url: "/api/auth/me",
        headers: { authorization: `Bearer ${vegToken}` },
      });
      userDb.profilesByUserId.delete(me.json().user.id as string);
      const noProfile = await app.inject({
        method: "POST",
        url: "/api/cart/items",
        headers: { authorization: `Bearer ${vegToken}` },
        payload: { dishId: "D0001", quantity: 1 },
      });
      expect(noProfile.statusCode).toBe(422);
      expect(noProfile.json().error.code).toBe("PROFILE_MISSING");
    });

    it("isolates carts across users and handles concurrent add-item requests safely", async () => {
      const tokenA = await createEvalToken(app, {
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
      });
      const tokenB = await createEvalToken(app, {
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
      });

      // Fire 5 concurrent add-item requests for user A.
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          app.inject({
            method: "POST",
            url: "/api/cart/items",
            headers: { authorization: `Bearer ${tokenA}` },
            payload: { dishId: "D0001", quantity: 1 },
          }),
        ),
      );
      for (const r of responses) {
        expect([200, 201]).toContain(r.statusCode);
      }

      const cartA = await app.inject({
        method: "GET",
        url: "/api/cart",
        headers: { authorization: `Bearer ${tokenA}` },
      });
      expect(cartA.json().data.items).toHaveLength(1);
      expect(cartA.json().data.items[0].quantity).toBe(5);
      expect(cartA.json().data.subtotal).toBe("1715.00");

      const itemAId = cartA.json().data.items[0].id as string;

      // User B sees empty cart and cannot modify/delete user A's cart item.
      const cartB = await app.inject({
        method: "GET",
        url: "/api/cart",
        headers: { authorization: `Bearer ${tokenB}` },
      });
      expect(cartB.json().data.status).toBe("EMPTY");

      const crossUpdate = await app.inject({
        method: "PATCH",
        url: `/api/cart/items/${itemAId}`,
        headers: { authorization: `Bearer ${tokenB}` },
        payload: { quantity: 1 },
      });
      const crossDelete = await app.inject({
        method: "DELETE",
        url: `/api/cart/items/${itemAId}`,
        headers: { authorization: `Bearer ${tokenB}` },
      });
      expect(crossUpdate.statusCode).toBe(404);
      expect(crossDelete.statusCode).toBe(404);
    });

    it("documents all Phase 3 endpoints in OpenAPI /docs/json", async () => {
      const spec = await app.inject({ method: "GET", url: "/docs/json" });
      expect(spec.statusCode).toBe(200);
      const paths = Object.keys(spec.json().paths);
      for (const route of [
        "/api/restaurants",
        "/api/restaurants/{id}",
        "/api/restaurants/{id}/availability",
        "/api/restaurants/{id}/menu",
        "/api/dishes/search",
        "/api/dishes/{id}",
        "/api/cart",
        "/api/cart/items",
        "/api/cart/items/{itemId}",
        "/api/cart/replace-restaurant",
      ]) {
        expect(paths).toContain(route);
      }
    });
  });
});
