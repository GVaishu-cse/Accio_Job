import { parseCsvRecords, parseJsonArray } from "./dataset-reader.js";
import {
  normalizeAllergens,
  parseAndNormalizeCsvAllergens,
  parseStrictBoolean,
  parseStrictNumber,
} from "./field-normalizer.js";
import { rawDishSchema } from "./schema-validator.js";
import type { NormalizedDish, ParseResult, ValidationIssue } from "./types.js";

function extractId(entry: unknown): string | null {
  if (typeof entry === "object" && entry !== null && "id" in entry) {
    const idVal = (entry as { id?: unknown }).id;
    return typeof idVal === "string" && idVal.trim().length > 0
      ? idVal.trim()
      : null;
  }
  return null;
}

function validateAndNormalize(
  entry: unknown,
  source: "json" | "csv",
  index: number,
  errors: ValidationIssue[],
): NormalizedDish | null {
  const parsed = rawDishSchema.safeParse(entry);
  if (!parsed.success) {
    const id = extractId(entry);
    for (const issue of parsed.error.issues) {
      errors.push({
        recordType: "dish",
        source,
        index,
        id,
        field: issue.path.join(".") || "<root>",
        message: issue.message,
      });
    }
    return null;
  }

  const data = parsed.data;
  return {
    id: data.id,
    restaurant_id: data.restaurant_id,
    name: data.name,
    veg_type: data.veg_type,
    jain_friendly: data.jain_friendly,
    spice_level: data.spice_level,
    allergens: normalizeAllergens(data.allergens),
    price: data.price,
    prep_minutes: data.prep_minutes,
    rating: data.rating,
  };
}

export function parseDishesJson(jsonText: string): ParseResult<NormalizedDish> {
  const rawItems = parseJsonArray(jsonText, "dishes.json");
  const records: NormalizedDish[] = [];
  const errors: ValidationIssue[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const normalized = validateAndNormalize(rawItems[i], "json", i, errors);
    if (normalized) {
      records.push(normalized);
    }
  }

  return {
    records,
    totalInputRecords: rawItems.length,
    errors,
  };
}

export function parseDishesCsv(csvText: string): ParseResult<NormalizedDish> {
  const rows = parseCsvRecords(csvText);
  const records: NormalizedDish[] = [];
  const errors: ValidationIssue[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row) continue;

    const id = row.id?.trim() || null;
    const coerced: Record<string, unknown> = {
      id: row.id ?? "",
      restaurant_id: row.restaurant_id ?? "",
      name: row.name ?? "",
      veg_type: row.veg_type?.trim() ?? "",
      allergens: parseAndNormalizeCsvAllergens(row.allergens ?? ""),
    };

    let conversionFailed = false;
    const convert = (field: string, fn: () => unknown): void => {
      try {
        coerced[field] = fn();
      } catch (err) {
        conversionFailed = true;
        errors.push({
          recordType: "dish",
          source: "csv",
          index: i,
          id,
          field,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    };

    convert("jain_friendly", () =>
      parseStrictBoolean(row.jain_friendly ?? "", "jain_friendly"),
    );
    convert("spice_level", () =>
      parseStrictNumber(row.spice_level ?? "", "spice_level"),
    );
    convert("price", () => parseStrictNumber(row.price ?? "", "price"));
    convert("prep_minutes", () =>
      parseStrictNumber(row.prep_minutes ?? "", "prep_minutes"),
    );
    convert("rating", () => parseStrictNumber(row.rating ?? "", "rating"));

    if (conversionFailed) {
      continue;
    }

    const normalized = validateAndNormalize(coerced, "csv", i, errors);
    if (normalized) {
      records.push(normalized);
    }
  }

  return {
    records,
    totalInputRecords: rows.length,
    errors,
  };
}
