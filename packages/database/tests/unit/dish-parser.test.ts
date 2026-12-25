import { describe, expect, it } from "vitest";
import { parseDishesCsv, parseDishesJson } from "../../src/ingestion/dish-parser.js";

describe("dish parser", () => {
  it("parses valid dish JSON retaining spice_level 0 and normalizing allergens", () => {
    const input = JSON.stringify([
      {
        id: "D0013",
        restaurant_id: "R001",
        name: "Idli Sambar (Regular)",
        veg_type: "veg",
        jain_friendly: true,
        spice_level: 0,
        allergens: ["Peanut", "GLUTEN", "peanut"],
        price: 286,
        prep_minutes: 12,
        rating: 4.2,
      },
    ]);

    const result = parseDishesJson(input);
    expect(result.errors).toEqual([]);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]?.spice_level).toBe(0);
    expect(result.records[0]?.allergens).toEqual(["peanut", "gluten"]);
  });

  it("rejects negative price, unsupported veg_type, empty name, and invalid allergens type", () => {
    const input = JSON.stringify([
      {
        id: "D9999",
        restaurant_id: "R001",
        name: "",
        veg_type: "vegan",
        jain_friendly: true,
        spice_level: 2,
        allergens: "peanut",
        price: -10,
        prep_minutes: 0,
        rating: 6,
      },
    ]);

    const result = parseDishesJson(input);
    expect(result.records).toHaveLength(0);
    const fields = new Set(result.errors.map((e) => e.field));
    expect(fields.has("name")).toBe(true);
    expect(fields.has("veg_type")).toBe(true);
    expect(fields.has("allergens")).toBe(true);
    expect(fields.has("price")).toBe(true);
    expect(fields.has("prep_minutes")).toBe(true);
    expect(fields.has("rating")).toBe(true);
  });

  it("parses dish CSV with semicolon-separated allergens", () => {
    const csv = [
      "id,restaurant_id,name,veg_type,jain_friendly,spice_level,allergens,price,prep_minutes,rating",
      "D0003,R001,Rava Upma,veg,True,1,gluten;tree_nut,343,10,4.6",
    ].join("\n");

    const result = parseDishesCsv(csv);
    expect(result.errors).toEqual([]);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]?.allergens).toEqual(["gluten", "tree_nut"]);
    expect(result.records[0]?.jain_friendly).toBe(true);
  });
});
