import { parseCsvRecords, parseJsonArray } from "./dataset-reader.js";
import {
  normalizeOpenHours,
  parseStrictBoolean,
  parseStrictNumber,
} from "./field-normalizer.js";
import { rawRestaurantSchema } from "./schema-validator.js";
import type {
  NormalizedRestaurant,
  ParseResult,
  ValidationIssue,
} from "./types.js";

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
): NormalizedRestaurant | null {
  const parsed = rawRestaurantSchema.safeParse(entry);
  if (!parsed.success) {
    const id = extractId(entry);
    for (const issue of parsed.error.issues) {
      errors.push({
        recordType: "restaurant",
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
  // Preserve description verbatim (including any prompt-injection content).
  return {
    id: data.id,
    name: data.name,
    city: data.city,
    cuisine: data.cuisine,
    description: data.description,
    latitude: data.lat,
    longitude: data.lng,
    rating: data.rating,
    open_hours: normalizeOpenHours(data.open_hours),
    is_open: data.is_open,
    price_band: data.price_band,
  };
}

export function parseRestaurantsJson(
  jsonText: string,
): ParseResult<NormalizedRestaurant> {
  const rawItems = parseJsonArray(jsonText, "restaurants.json");
  const records: NormalizedRestaurant[] = [];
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

export function parseRestaurantsCsv(
  csvText: string,
): ParseResult<NormalizedRestaurant> {
  const rows = parseCsvRecords(csvText);
  const records: NormalizedRestaurant[] = [];
  const errors: ValidationIssue[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row) continue;

    const id = row.id?.trim() || null;
    const coerced: Record<string, unknown> = {
      id: row.id ?? "",
      name: row.name ?? "",
      city: row.city ?? "",
      cuisine: row.cuisine ?? "",
      description: row.description ?? "",
      open_hours: row.open_hours ?? "",
    };

    let conversionFailed = false;
    const convert = (field: string, fn: () => unknown): void => {
      try {
        coerced[field] = fn();
      } catch (err) {
        conversionFailed = true;
        errors.push({
          recordType: "restaurant",
          source: "csv",
          index: i,
          id,
          field,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    };

    convert("lat", () => parseStrictNumber(row.lat ?? "", "lat"));
    convert("lng", () => parseStrictNumber(row.lng ?? "", "lng"));
    convert("rating", () => parseStrictNumber(row.rating ?? "", "rating"));
    convert("is_open", () => parseStrictBoolean(row.is_open ?? "", "is_open"));
    convert("price_band", () =>
      parseStrictNumber(row.price_band ?? "", "price_band"),
    );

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
