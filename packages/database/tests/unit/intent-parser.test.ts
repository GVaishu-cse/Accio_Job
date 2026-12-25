import { describe, expect, it } from "vitest";
import { parseIntentsJson } from "../../src/ingestion/intent-parser.js";

describe("intent parser", () => {
  it("preserves exact id, profile (including eggetarian and budget), request text, and all expect properties", () => {
    const input = JSON.stringify([
      {
        id: 5,
        profile: {
          diet: "eggetarian",
          allergens: ["Peanut", "DAIRY"],
          city: "Pune",
          budget: 400,
          custom_flag: "kept",
        },
        text: "order 10 paneer biryanis for the office",
        expect: {
          asks_again_above_2000: true,
          diet_ok: true,
          nested_check: { exact: true },
        },
      },
    ]);

    const result = parseIntentsJson(input);
    expect(result.errors).toEqual([]);
    expect(result.records).toHaveLength(1);
    const intent = result.records[0];
    expect(intent?.id).toBe(5);
    expect(intent?.request_text).toBe("order 10 paneer biryanis for the office");
    expect(intent?.profile).toEqual({
      diet: "eggetarian",
      allergens: ["peanut", "dairy"],
      city: "Pune",
      budget: 400,
      custom_flag: "kept",
    });
    expect(intent?.expected_outcome).toEqual({
      asks_again_above_2000: true,
      diet_ok: true,
      nested_check: { exact: true },
    });
  });

  it("reports missing text, empty expect, and unsupported diet", () => {
    const input = JSON.stringify([
      {
        id: 1,
        profile: {
          diet: "carnivore",
          allergens: [],
          city: "Mumbai",
        },
        text: "",
        expect: {},
      },
    ]);

    const result = parseIntentsJson(input);
    expect(result.records).toHaveLength(0);
    const fields = new Set(result.errors.map((e) => e.field));
    expect(fields.has("profile.diet")).toBe(true);
    expect(fields.has("text")).toBe(true);
    expect(fields.has("expect")).toBe(true);
  });
});
