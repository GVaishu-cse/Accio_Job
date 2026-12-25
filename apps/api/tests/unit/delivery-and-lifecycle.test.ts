import { OrderStatus } from "@twiggy-genie/database";
import { describe, expect, it } from "vitest";
import { estimateDeliveryEta } from "../../src/modules/delivery/delivery-eta.service.js";
import { calculateHaversineDistanceKm } from "../../src/modules/delivery/distance-calculator.js";
import {
  generateConfirmationId,
  generateOrderNumber,
  hashConfirmationId,
} from "../../src/modules/orders/confirmation-token.js";
import { OrderLifecycleService } from "../../src/modules/orders/services/order-lifecycle.service.js";
import { PricingService } from "../../src/modules/pricing/pricing.service.js";

describe("Delivery ETA & Haversine distance", () => {
  it("computes straight-line Haversine distance and clearly labelled simulated ETA", () => {
    const distance = calculateHaversineDistanceKm(
      { latitude: 13.04221, longitude: 77.61355 },
      { latitude: 12.9716, longitude: 77.5946 },
    );
    expect(distance).toBeGreaterThan(7);
    expect(distance).toBeLessThan(9);

    const eta = estimateDeliveryEta({
      restaurantCoords: { latitude: 13.04221, longitude: 77.61355 },
      deliveryCoords: { latitude: 12.9716, longitude: 77.5946 },
      prepMinutes: 18,
      config: { averageSpeedKmh: 25, roadFactor: 1.3 },
    });
    expect(eta).not.toBeNull();
    expect(eta?.isSimulated).toBe(true);
    expect(eta?.method).toBe("haversine_with_prep_time");
    expect(eta?.prepMinutes).toBe(18);
    expect(eta?.estimatedDeliveryMinutes).toBeGreaterThan(18);
  });

  it("returns null when coordinates or prep time are missing", () => {
    expect(
      estimateDeliveryEta({
        restaurantCoords: { latitude: 13.04, longitude: 77.61 },
        deliveryCoords: null,
        prepMinutes: 15,
        config: { averageSpeedKmh: 25, roadFactor: 1.3 },
      }),
    ).toBeNull();
  });
});

describe("Confirmation token security & high-value threshold", () => {
  it("generates unique high-entropy confirmation IDs and hashes them deterministically", () => {
    const a = generateConfirmationId();
    const b = generateConfirmationId();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
    const hash = hashConfirmationId(a);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toBe(a);
    expect(generateOrderNumber()).toMatch(/^TG-\d{8}-[A-F0-9]{8}$/);
  });

  it("requires high-value approval strictly above ₹2,000.00", () => {
    const pricing = new PricingService("2000.00");

    const exact2000 = pricing.calculateOrderPricing([
      { id: "1", dishId: "D1", quantity: 1, unitPrice: "2000.00" },
    ]);
    expect(exact2000.total).toBe("2000.00");
    expect(exact2000.requiresHighValueApproval).toBe(false);

    const above2000 = pricing.calculateOrderPricing([
      { id: "1", dishId: "D1", quantity: 1, unitPrice: "2000.01" },
    ]);
    expect(above2000.total).toBe("2000.01");
    expect(above2000.requiresHighValueApproval).toBe(true);
  });
});

describe("OrderLifecycleService FSM", () => {
  const fsm = new OrderLifecycleService();

  it("permits only valid forward transitions and PLACED -> CANCELLED", () => {
    expect(fsm.canTransition(OrderStatus.PLACED, OrderStatus.ACCEPTED)).toBe(true);
    expect(fsm.canTransition(OrderStatus.ACCEPTED, OrderStatus.PREPARING)).toBe(true);
    expect(fsm.canTransition(OrderStatus.PREPARING, OrderStatus.OUT_FOR_DELIVERY)).toBe(true);
    expect(fsm.canTransition(OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED)).toBe(true);
    expect(fsm.canTransition(OrderStatus.PLACED, OrderStatus.CANCELLED)).toBe(true);
  });

  it("rejects arbitrary, reverse, and post-terminal transitions", () => {
    expect(() =>
      fsm.assertValidTransition(OrderStatus.PLACED, OrderStatus.DELIVERED),
    ).toThrow();
    expect(() =>
      fsm.assertValidTransition(OrderStatus.ACCEPTED, OrderStatus.PLACED),
    ).toThrow();
    expect(() =>
      fsm.assertValidTransition(OrderStatus.DELIVERED, OrderStatus.CANCELLED),
    ).toThrow();
    expect(() =>
      fsm.assertValidTransition(OrderStatus.CANCELLED, OrderStatus.PREPARING),
    ).toThrow();
    expect(() =>
      fsm.assertValidTransition(OrderStatus.ACCEPTED, OrderStatus.CANCELLED),
    ).toThrow();
  });
});
