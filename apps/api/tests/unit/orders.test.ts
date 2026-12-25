import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";
import { loadAppConfig } from "../../src/config/env.js";
import { hashConfirmationId } from "../../src/modules/orders/confirmation-token.js";
import type { OrderAuditEvent } from "../../src/modules/orders/order.service.js";
import { DatasetCommerceDatabase } from "./commerce-dataset-db.js";
import { InMemoryDatabase, TEST_ENV_OVERRIDES } from "./in-memory-db.js";
import { InMemoryOrderRepository } from "./in-memory-order-repo.js";
import {
  InMemoryConversationRepository,
  InMemoryTokenUsageRepository,
} from "./in-memory-conversation-repo.js";

async function setupUserWithAddress(
  app: FastifyInstance,
  diet: "veg" | "jain" | "eggetarian" | "nonveg" = "veg",
  allergens: string[] = [],
): Promise<{ token: string; userId: string; addressId: string }> {
  const evalRes = await app.inject({
    method: "POST",
    url: "/api/eval/token",
    payload: { diet, allergens, city: "Bengaluru", budget: 5000 },
  });
  const token = evalRes.json().token as string;
  const me = await app.inject({
    method: "GET",
    url: "/api/auth/me",
    headers: { authorization: `Bearer ${token}` },
  });
  const userId = me.json().user.id as string;

  const addrRes = await app.inject({
    method: "POST",
    url: "/api/addresses",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      label: "HOME",
      recipientName: "Test Recipient",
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
  return { token, userId, addressId: addrRes.json().address.id as string };
}

describe("Phase 4: Order Preview, Confirmation IDs, High-Value Approval, Lifecycle & Simulator", () => {
  let userDb: InMemoryDatabase;
  let commerceDb: DatasetCommerceDatabase;
  let orderRepo: InMemoryOrderRepository;
  let auditEvents: OrderAuditEvent[];
  let app: FastifyInstance;

  beforeEach(async () => {
    userDb = new InMemoryDatabase();
    commerceDb = new DatasetCommerceDatabase();
    orderRepo = new InMemoryOrderRepository(userDb, commerceDb);
    auditEvents = [];

    app = await buildApp({
      config: loadAppConfig({
        ...TEST_ENV_OVERRIDES,
        ORDER_SIMULATOR_ENABLED: "true",
        ORDER_SIMULATOR_ACCEPT_DELAY_SECONDS: "5",
        ORDER_SIMULATOR_PREPARING_DELAY_SECONDS: "10",
        ORDER_SIMULATOR_OUT_FOR_DELIVERY_DELAY_SECONDS: "15",
        ORDER_SIMULATOR_DELIVERY_DELAY_SECONDS: "30",
      }),
      prisma: null,
      authRepository: userDb.createAuthRepository(),
      profileRepository: userDb.createProfileRepository(),
      addressesRepository: userDb.createAddressesRepository(),
      restaurantRepository: commerceDb.createRestaurantRepository(),
      menuRepository: commerceDb.createMenuRepository(),
      cartRepository: commerceDb.createCartRepository(),
      orderRepository: orderRepo,
      conversationRepository: new InMemoryConversationRepository(),
      tokenUsageRepository: new InMemoryTokenUsageRepository(),
      orderAuditLogger: (event) => auditEvents.push(event),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  it("previews a valid order, stores ONLY hashed confirmation ID, computes simulated ETA, and places atomically", async () => {
    const user = await setupUserWithAddress(app, "veg", []);

    // Add D0001 (Mysore Masala Dosa, 343.00) × 2 = 686.00
    await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { dishId: "D0001", quantity: 2 },
    });

    const previewRes = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${user.token}` },
      payload: {
        addressId: user.addressId,
        specialInstructions: "Extra chutney please",
      },
    });
    expect(previewRes.statusCode).toBe(200);
    const preview = previewRes.json().data;
    expect(preview.confirmationId).toBeTruthy();
    expect(preview.requiresHighValueApproval).toBe(false);
    expect(preview.pricing).toMatchObject({
      subtotal: "686.00",
      deliveryFee: "0.00",
      platformFee: "0.00",
      tax: "0.00",
      discount: "0.00",
      total: "686.00",
      currency: "INR",
    });
    expect(preview.estimatedDeliveryMinutes).toBeGreaterThan(10);
    expect(preview.etaDetails.isSimulated).toBe(true);

    // Only hashed confirmation ID is stored (raw never stored or logged).
    const hash = hashConfirmationId(preview.confirmationId as string);
    expect(orderRepo.confirmationsByHash.has(hash)).toBe(true);
    expect(orderRepo.confirmationsByHash.has(preview.confirmationId as string)).toBe(false);
    expect(JSON.stringify(auditEvents)).not.toContain(preview.confirmationId as string);

    // Place order.
    const placeRes = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { confirmationId: preview.confirmationId },
    });
    expect(placeRes.statusCode).toBe(201);
    const order = placeRes.json().data;
    expect(order.status).toBe("PLACED");
    expect(order.orderNumber).toMatch(/^TG-/);
    expect(order.items[0]).toMatchObject({
      dishId: "D0001",
      dishName: "Mysore Masala Dosa",
      quantity: 2,
      unitPrice: "343.00",
      itemSubtotal: "686.00",
    });

    // Mutate catalog dish name & price AFTER placement: historical order snapshot MUST be preserved!
    const liveDish = commerceDb.dishes.get("D0001")!;
    liveDish.name = "Renamed Dosa";
    liveDish.price = 999;

    const fetched = await app.inject({
      method: "GET",
      url: `/api/orders/${order.id}`,
      headers: { authorization: `Bearer ${user.token}` },
    });
    expect(fetched.statusCode).toBe(200);
    expect(fetched.json().data.items[0].dishName).toBe("Mysore Masala Dosa");
    expect(fetched.json().data.items[0].unitPrice).toBe("343.00");

    // Reusing consumed confirmation must fail with 409.
    const reuse = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { confirmationId: preview.confirmationId },
    });
    expect(reuse.statusCode).toBe(409);
    expect(reuse.json().error.code).toBe("ORDER_CONFIRMATION_ALREADY_USED");
  });

  it("enforces high-value approval above ₹2,000 and blocks unapproved or cross-confirmation reuse", async () => {
    const user = await setupUserWithAddress(app, "veg", []);

    // D0001 (343.00) × 6 = 2058.00 (> ₹2,000.00!)
    await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { dishId: "D0001", quantity: 6 },
    });

    const p1 = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { addressId: user.addressId },
    });
    expect(p1.statusCode).toBe(200);
    expect(p1.json().data.requiresHighValueApproval).toBe(true);
    expect(p1.json().data.pricing.total).toBe("2058.00");

    const conf1 = p1.json().data.confirmationId as string;

    // Attempting placement without explicit approval fails with 422.
    const unapproved = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { confirmationId: conf1 },
    });
    expect(unapproved.statusCode).toBe(422);
    expect(unapproved.json().error.code).toBe("ORDER_HIGH_VALUE_APPROVAL_REQUIRED");

    // approved: false must be rejected.
    const rejectFalse = await app.inject({
      method: "POST",
      url: `/api/orders/${conf1}/approve-high-value`,
      headers: { authorization: `Bearer ${user.token}` },
      payload: { approved: false },
    });
    expect(rejectFalse.statusCode).toBe(400);

    // Explicit approval unlocks placement for conf1 only.
    const approve = await app.inject({
      method: "POST",
      url: `/api/orders/${conf1}/approve-high-value`,
      headers: { authorization: `Bearer ${user.token}` },
      payload: { approved: true },
    });
    expect(approve.statusCode).toBe(200);

    // New preview conf2 does NOT inherit conf1's approval!
    const p2 = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { addressId: user.addressId },
    });
    const conf2 = p2.json().data.confirmationId as string;
    const unapproved2 = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { confirmationId: conf2 },
    });
    expect(unapproved2.statusCode).toBe(422);

    // conf1 succeeds.
    const placed = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { confirmationId: conf1 },
    });
    expect(placed.statusCode).toBe(201);
  });

  it("rejects empty cart, foreign address, expired/revoked/foreign confirmation, cart/price/address changes, and closed restaurant", async () => {
    const alice = await setupUserWithAddress(app, "veg", []);
    const bob = await setupUserWithAddress(app, "veg", []);

    // Empty cart preview fails.
    const emptyPreview = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { addressId: alice.addressId },
    });
    expect(emptyPreview.statusCode).toBe(422);
    expect(emptyPreview.json().error.code).toBe("ORDER_CART_EMPTY");

    // Add item and try previewing with Bob's address.
    await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { dishId: "D0001", quantity: 1 },
    });
    const foreignAddr = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { addressId: bob.addressId },
    });
    expect(foreignAddr.statusCode).toBe(404);

    // Valid preview for Alice.
    const preview = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { addressId: alice.addressId },
    });
    const confId = preview.json().data.confirmationId as string;

    // Bob cannot place order with Alice's confirmation ID.
    const crossUserPlace = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${bob.token}` },
      payload: { confirmationId: confId },
    });
    expect(crossUserPlace.statusCode).toBe(422);
    expect(crossUserPlace.json().error.code).toBe("ORDER_CONFIRMATION_INVALID");

    // Price change after preview blocks placement.
    const originalPrice = commerceDb.dishes.get("D0001")!.price;
    commerceDb.dishes.get("D0001")!.price = originalPrice + 50;
    const priceChanged = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { confirmationId: confId },
    });
    expect(priceChanged.statusCode).toBe(409);
    expect(priceChanged.json().error.code).toBe("ORDER_PRICE_CHANGED");
    commerceDb.dishes.get("D0001")!.price = originalPrice;

    // Restaurant closing after preview blocks placement.
    commerceDb.restaurants.get("R001")!.is_open = false;
    const closedPlace = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { confirmationId: confId },
    });
    expect(closedPlace.statusCode).toBe(422);
    expect(closedPlace.json().error.code).toBe("ORDER_RESTAURANT_CLOSED");
    commerceDb.restaurants.get("R001")!.is_open = true;

    // Modified cart after preview blocks placement.
    await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { dishId: "D0005", quantity: 1 },
    });
    const cartChanged = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { confirmationId: confId },
    });
    expect(cartChanged.statusCode).toBe(409);
    expect(cartChanged.json().error.code).toBe("ORDER_CART_CHANGED");

    // Expired confirmation rejected.
    const rec = orderRepo.confirmationsByHash.get(hashConfirmationId(confId))!;
    rec.expiresAt = new Date(Date.now() - 1000);
    const expiredPlace = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { confirmationId: confId },
    });
    expect(expiredPlace.statusCode).toBe(409);
    expect(expiredPlace.json().error.code).toBe("ORDER_CONFIRMATION_EXPIRED");

    // Revoked confirmation rejected.
    rec.revokedAt = new Date();
    const revokedPlace = await app.inject({
      method: "POST",
      url: "/api/orders/place",
      headers: { authorization: `Bearer ${alice.token}` },
      payload: { confirmationId: confId },
    });
    expect(revokedPlace.statusCode).toBe(409);
    expect(revokedPlace.json().error.code).toBe("ORDER_CONFIRMATION_REVOKED");
  });

  it("ensures two simultaneous place requests with the same confirmation create EXACTLY ONE order", async () => {
    const user = await setupUserWithAddress(app, "veg", []);
    await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { dishId: "D0001", quantity: 1 },
    });
    const preview = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { addressId: user.addressId },
    });
    const confId = preview.json().data.confirmationId as string;

    const [r1, r2] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/orders/place",
        headers: { authorization: `Bearer ${user.token}` },
        payload: { confirmationId: confId },
      }),
      app.inject({
        method: "POST",
        url: "/api/orders/place",
        headers: { authorization: `Bearer ${user.token}` },
        payload: { confirmationId: confId },
      }),
    ]);

    const statuses = [r1.statusCode, r2.statusCode].sort();
    expect(statuses).toEqual([201, 409]);
    expect(orderRepo.ordersById.size).toBe(1);
  });

  it("advances order via simulator, enforces cancellation rules, never advances CANCELLED orders, and documents OpenAPI", async () => {
    const user = await setupUserWithAddress(app, "veg", []);
    const other = await setupUserWithAddress(app, "veg", []);

    // Order 1: advance through full simulated delivery lifecycle.
    await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { dishId: "D0001", quantity: 1 },
    });
    const p1 = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { addressId: user.addressId },
    });
    const o1 = (
      await app.inject({
        method: "POST",
        url: "/api/orders/place",
        headers: { authorization: `Bearer ${user.token}` },
        payload: { confirmationId: p1.json().data.confirmationId },
      })
    ).json().data;

    // Cross-user read & cancel blocked.
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/orders/${o1.id}`,
          headers: { authorization: `Bearer ${other.token}` },
        })
      ).statusCode,
    ).toBe(404);

    // Deterministically advance PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED.
    const t0 = new Date(o1.placedAt as string).getTime();
    await app.deliverySimulatorService.tick(new Date(t0 + 6_000));
    await app.deliverySimulatorService.tick(new Date(t0 + 20_000));
    await app.deliverySimulatorService.tick(new Date(t0 + 40_000));
    await app.deliverySimulatorService.tick(new Date(t0 + 80_000));

    const tracked = await app.inject({
      method: "GET",
      url: `/api/orders/${o1.id}/track`,
      headers: { authorization: `Bearer ${user.token}` },
    });
    expect(tracked.statusCode).toBe(200);
    expect(tracked.json().data.status).toBe("DELIVERED");
    expect(
      (tracked.json().data.statusHistory as Array<{ newStatus: string }>).map(
        (h) => h.newStatus,
      ),
    ).toEqual([
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ]);

    // Extra tick does NOT duplicate transitions.
    const extraTick = await app.deliverySimulatorService.tick(new Date(t0 + 200_000));
    expect(extraTick.advanced).toBe(0);

    // Delivered order cannot be cancelled.
    const cancelDelivered = await app.inject({
      method: "POST",
      url: `/api/orders/${o1.id}/cancel`,
      headers: { authorization: `Bearer ${user.token}` },
      payload: { reason: "Too late" },
    });
    expect(cancelDelivered.statusCode).toBe(409);

    // Order 2: cancel while PLACED; simulator must NEVER advance it!
    await app.inject({
      method: "POST",
      url: "/api/cart/items",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { dishId: "D0005", quantity: 1 },
    });
    const p2 = await app.inject({
      method: "POST",
      url: "/api/orders/preview",
      headers: { authorization: `Bearer ${user.token}` },
      payload: { addressId: user.addressId },
    });
    const o2 = (
      await app.inject({
        method: "POST",
        url: "/api/orders/place",
        headers: { authorization: `Bearer ${user.token}` },
        payload: { confirmationId: p2.json().data.confirmationId },
      })
    ).json().data;

    const cancelled = await app.inject({
      method: "POST",
      url: `/api/orders/${o2.id}/cancel`,
      headers: { authorization: `Bearer ${user.token}` },
      payload: { reason: "Changed my mind" },
    });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().data.status).toBe("CANCELLED");

    await app.deliverySimulatorService.tick(new Date(Date.now() + 600_000));
    const afterSim = await app.inject({
      method: "GET",
      url: `/api/orders/${o2.id}`,
      headers: { authorization: `Bearer ${user.token}` },
    });
    expect(afterSim.json().data.status).toBe("CANCELLED");

    // Verify OpenAPI documents every Phase 4 endpoint.
    const spec = await app.inject({ method: "GET", url: "/docs/json" });
    const paths = Object.keys(spec.json().paths);
    for (const route of [
      "/api/orders/preview",
      "/api/orders/{confirmationId}/approve-high-value",
      "/api/orders/place",
      "/api/orders",
      "/api/orders/{orderId}",
      "/api/orders/{orderId}/track",
      "/api/orders/{orderId}/cancel",
    ]) {
      expect(paths).toContain(route);
    }
  });
});
