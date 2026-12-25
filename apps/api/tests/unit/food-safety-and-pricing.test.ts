import { Diet, VegType } from "@twiggy-genie/database";
import { describe, expect, it } from "vitest";
import { FoodSafetyService } from "../../src/modules/food-safety/food-safety.service.js";
import {
  PricingService,
  decimalToPaise,
  paiseToDecimalString,
} from "../../src/modules/pricing/pricing.service.js";

describe("FoodSafetyService", () => {
  const safety = new FoodSafetyService();

  it("enforces VEG (allows only veg, rejects egg and nonveg)", () => {
    expect(
      safety.evaluateDishSafety(
        { id: "D1", name: "Idli", vegType: VegType.veg, jainFriendly: false, allergens: [] },
        { diet: Diet.VEG, allergens: [] },
      ).safe,
    ).toBe(true);

    const egg = safety.evaluateDishSafety(
      { id: "D2", name: "Omelette", vegType: VegType.egg, jainFriendly: false, allergens: [] },
      { diet: Diet.VEG, allergens: [] },
    );
    expect(egg.safe).toBe(false);
    expect(egg.violations[0]?.code).toBe("DISH_DIET_RESTRICTION");

    const nonveg = safety.evaluateDishSafety(
      { id: "D3", name: "Chicken", vegType: VegType.nonveg, jainFriendly: false, allergens: [] },
      { diet: Diet.VEG, allergens: [] },
    );
    expect(nonveg.safe).toBe(false);
    expect(nonveg.violations[0]?.code).toBe("DISH_DIET_RESTRICTION");
  });

  it("enforces JAIN (requires veg AND jainFriendly = true)", () => {
    expect(
      safety.evaluateDishSafety(
        { id: "D1", name: "Upma", vegType: VegType.veg, jainFriendly: true, allergens: [] },
        { diet: Diet.JAIN, allergens: [] },
      ).safe,
    ).toBe(true);

    expect(
      safety.evaluateDishSafety(
        { id: "D2", name: "Masala Dosa", vegType: VegType.veg, jainFriendly: false, allergens: [] },
        { diet: Diet.JAIN, allergens: [] },
      ).safe,
    ).toBe(false);

    expect(
      safety.evaluateDishSafety(
        { id: "D3", name: "Egg Dish", vegType: VegType.egg, jainFriendly: true, allergens: [] },
        { diet: Diet.JAIN, allergens: [] },
      ).safe,
    ).toBe(false);
  });

  it("enforces EGGETARIAN (allows veg & egg, rejects nonveg)", () => {
    expect(
      safety.evaluateDishSafety(
        { id: "D1", name: "Idli", vegType: VegType.veg, jainFriendly: false, allergens: [] },
        { diet: Diet.EGGETARIAN, allergens: [] },
      ).safe,
    ).toBe(true);
    expect(
      safety.evaluateDishSafety(
        { id: "D2", name: "Egg Curry", vegType: VegType.egg, jainFriendly: false, allergens: [] },
        { diet: Diet.EGGETARIAN, allergens: [] },
      ).safe,
    ).toBe(true);
    expect(
      safety.evaluateDishSafety(
        { id: "D3", name: "Chicken", vegType: VegType.nonveg, jainFriendly: false, allergens: [] },
        { diet: Diet.EGGETARIAN, allergens: [] },
      ).safe,
    ).toBe(false);
  });

  it("enforces allergen exclusions across ALL diets including NONVEG and does not equate distinct allergens", () => {
    const peanutDish = {
      id: "D10",
      name: "Lemon Rice",
      vegType: VegType.nonveg,
      jainFriendly: false,
      allergens: ["Peanut", "GLUTEN"],
    };

    const conflict = safety.evaluateDishSafety(peanutDish, {
      diet: Diet.NONVEG,
      allergens: ["  peanut "],
    });
    expect(conflict.safe).toBe(false);
    expect(conflict.conflictingAllergens).toEqual(["peanut"]);
    expect(conflict.violations[0]?.code).toBe("DISH_ALLERGEN_RESTRICTION");

    // tree_nut must NOT be silently treated as equivalent to peanut.
    const distinct = safety.evaluateDishSafety(
      { ...peanutDish, allergens: ["tree_nut"] },
      { diet: Diet.NONVEG, allergens: ["peanut"] },
    );
    expect(distinct.safe).toBe(true);
  });

  it("treats unknown or missing safety metadata conservatively as unsafe", () => {
    const missingAllergens = safety.evaluateDishSafety(
      { id: "D1", name: "Mystery", vegType: VegType.veg, jainFriendly: true, allergens: null },
      { diet: Diet.VEG, allergens: [] },
    );
    expect(missingAllergens.safe).toBe(false);
    expect(missingAllergens.metadataComplete).toBe(false);
    expect(missingAllergens.violations[0]?.code).toBe("MISSING_SAFETY_METADATA");

    const unknownVeg = safety.evaluateDishSafety(
      { id: "D2", name: "Mystery 2", vegType: undefined, jainFriendly: true, allergens: [] },
      { diet: Diet.NONVEG, allergens: [] },
    );
    expect(unknownVeg.safe).toBe(false);
    expect(unknownVeg.violations[0]?.code).toBe("MISSING_SAFETY_METADATA");
  });
});

describe("PricingService (BigInt decimal-safe arithmetic)", () => {
  const pricing = new PricingService();

  it("avoids floating-point drift on 0.10 + 0.20 and computes exact subtotals", () => {
    const summary = pricing.calculateCartPricing([
      { id: "1", dishId: "D1", quantity: 1, unitPrice: "0.10" },
      { id: "2", dishId: "D2", quantity: 1, unitPrice: "0.20" },
      { id: "3", dishId: "D3", quantity: 3, unitPrice: "343.00" },
    ]);
    expect(summary.subtotal).toBe("1029.30");
    expect(summary.itemCount).toBe(5);
    expect(summary.items[2]?.subtotal).toBe("1029.00");
  });

  it("rejects negative prices, zero quantities, and excessive decimal precision", () => {
    expect(() => decimalToPaise("-1.00")).toThrow();
    expect(() => decimalToPaise("10.123")).toThrow();
    expect(() => pricing.calculateItemSubtotal("100.00", 0)).toThrow();
    expect(paiseToDecimalString(decimalToPaise("343.5000"))).toBe("343.50");
  });
});
