import { describe, expect, it } from "vitest";
import { getDatasetPaths } from "../../src/env.js";
import {
  checkJsonCsvConsistency,
  compareDishes,
  compareRestaurants,
} from "../../src/ingestion/consistency-checker.js";
import { processDataset } from "../../src/ingestion/ingestion-report.js";
import type {
  NormalizedDish,
  NormalizedRestaurant,
} from "../../src/ingestion/types.js";

const baseRestaurant: NormalizedRestaurant = {
  id: "R001",
  name: "Chaat Hub 1",
  city: "Bengaluru",
  cuisine: "South Indian",
  description: "South Indian favourites.",
  latitude: 13.04221,
  longitude: 77.61355,
  rating: 4.7,
  open_hours: {
    raw: "10:00-23:00",
    open: "10:00",
    close: "23:00",
    closes_next_day: false,
  },
  is_open: true,
  price_band: 2,
};

const baseDish: NormalizedDish = {
  id: "D0001",
  restaurant_id: "R001",
  name: "Rava Upma",
  veg_type: "veg",
  jain_friendly: true,
  spice_level: 1,
  allergens: ["gluten", "tree_nut"],
  price: 343,
  prep_minutes: 10,
  rating: 4.6,
};

describe("JSON vs CSV consistency checker", () => {
  it("reports consistent when restaurant and dish records match", () => {
    const report = checkJsonCsvConsistency(
      [baseRestaurant],
      [{ ...baseRestaurant }],
      [baseDish],
      [{ ...baseDish, allergens: ["tree_nut", "gluten"] }],
    );
    expect(report.consistent).toBe(true);
  });

  it("detects missing IDs and field mismatches", () => {
    const rResult = compareRestaurants(
      [baseRestaurant],
      [{ ...baseRestaurant, rating: 4.2 }],
    );
    expect(rResult.consistent).toBe(false);
    expect(rResult.discrepancies).toHaveLength(1);
    expect(rResult.discrepancies[0]?.field).toBe("rating");

    const dResult = compareDishes(
      [baseDish],
      [{ ...baseDish, id: "D0002", price: 999 }],
    );
    expect(dResult.consistent).toBe(false);
    expect(dResult.missingInCsv).toEqual(["D0001"]);
    expect(dResult.missingInJson).toEqual(["D0002"]);
  });
});

describe("official Twiggy Genie v1 dataset end-to-end processing", () => {
  it("validates 120 restaurants, 3,000 dishes, 40 intents, all 6 cities, and exact JSON/CSV parity", () => {
    const { originalDir } = getDatasetPaths();
    const bundle = processDataset(originalDir, "v1.0.0");

    expect(bundle.report.status).toBe("success");
    expect(bundle.report.counts.restaurants).toEqual({
      total: 120,
      valid: 120,
      invalid: 0,
      duplicates: 0,
    });
    expect(bundle.report.counts.dishes).toEqual({
      total: 3000,
      valid: 3000,
      invalid: 0,
      duplicates: 0,
    });
    expect(bundle.report.counts.intents).toEqual({
      total: 40,
      valid: 40,
      invalid: 0,
      duplicates: 0,
    });
    expect(bundle.report.relationships.valid).toBe(true);
    expect(bundle.report.relationships.missingCities).toEqual([]);
    expect(bundle.report.consistency.consistent).toBe(true);
    expect(bundle.report.statistics.spiceLevels["0"]).toBeGreaterThan(0);
    expect(
      bundle.report.statistics.potentialPromptInjectionCount,
    ).toBeGreaterThan(0);
  });
});
