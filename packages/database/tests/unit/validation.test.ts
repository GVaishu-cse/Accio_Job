import { describe, expect, it } from "vitest";
import { detectDuplicateIds } from "../../src/ingestion/duplicate-detector.js";
import { validateRelationships } from "../../src/ingestion/relationship-validator.js";
import type {
  NormalizedDish,
  NormalizedRestaurant,
} from "../../src/ingestion/types.js";

const makeRestaurant = (
  id: string,
  city: NormalizedRestaurant["city"] = "Bengaluru",
): NormalizedRestaurant => ({
  id,
  name: `Restaurant ${id}`,
  city,
  cuisine: "South Indian",
  description: "Fresh food.",
  latitude: 12.97,
  longitude: 77.59,
  rating: 4.5,
  open_hours: {
    raw: "10:00-23:00",
    open: "10:00",
    close: "23:00",
    closes_next_day: false,
  },
  is_open: true,
  price_band: 2,
});

const makeDish = (id: string, restaurantId: string): NormalizedDish => ({
  id,
  restaurant_id: restaurantId,
  name: `Dish ${id}`,
  veg_type: "veg",
  jain_friendly: true,
  spice_level: 2,
  allergens: [],
  price: 250,
  prep_minutes: 15,
  rating: 4.2,
});

describe("duplicate detector", () => {
  it("detects duplicate IDs and reports all offending indices", () => {
    const items = [
      makeRestaurant("R001"),
      makeRestaurant("R002"),
      makeRestaurant("R001"),
      makeRestaurant("R003"),
      makeRestaurant("R001"),
    ];

    const res = detectDuplicateIds(items, "restaurant");
    expect(res.hasDuplicates).toBe(true);
    expect(res.uniqueRecords).toHaveLength(3);
    expect(res.duplicates).toEqual([
      { recordType: "restaurant", id: "R001", indices: [0, 2, 4] },
    ]);
  });

  it("reports clean input when all IDs are unique", () => {
    const res = detectDuplicateIds(
      [makeDish("D0001", "R001"), makeDish("D0002", "R001")],
      "dish",
    );
    expect(res.hasDuplicates).toBe(false);
    expect(res.duplicates).toEqual([]);
  });
});

describe("relationship validator", () => {
  it("flags orphan dishes referencing non-existent restaurant IDs", () => {
    const res = validateRelationships(
      [makeRestaurant("R001", "Bengaluru")],
      [makeDish("D0001", "R001"), makeDish("D0002", "R999")],
    );
    expect(res.valid).toBe(false);
    expect(res.orphanDishes).toEqual([
      { dishId: "D0002", restaurantId: "R999" },
    ]);
    expect(res.missingCities).toHaveLength(5);
  });

  it("passes when all dish foreign keys exist", () => {
    const res = validateRelationships(
      [makeRestaurant("R001", "Bengaluru"), makeRestaurant("R002", "Mumbai")],
      [
        makeDish("D0001", "R001"),
        makeDish("D0002", "R001"),
        makeDish("D0003", "R002"),
      ],
    );
    expect(res.valid).toBe(true);
    expect(res.orphanDishes).toEqual([]);
    expect(res.dishesPerRestaurant.min).toBe(1);
    expect(res.dishesPerRestaurant.max).toBe(2);
  });
});
