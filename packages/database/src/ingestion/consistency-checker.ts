import { roundToScale } from "./field-normalizer.js";
import type {
  ConsistencyReport,
  EntityConsistencyResult,
  FieldDiscrepancy,
  NormalizedDish,
  NormalizedRestaurant,
} from "./types.js";

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function compareSortedAllergens(
  a: readonly string[],
  b: readonly string[],
): boolean {
  const sa = [...a].sort();
  const sb = [...b].sort();
  return arraysEqual(sa, sb);
}

/**
 * Compares restaurants parsed from JSON (canonical) against CSV (independent verification).
 * Reports all missing IDs and field-level mismatches without silently picking a winner.
 */
export function compareRestaurants(
  jsonRecords: readonly NormalizedRestaurant[],
  csvRecords: readonly NormalizedRestaurant[],
): EntityConsistencyResult {
  const jsonMap = new Map(jsonRecords.map((r) => [r.id, r]));
  const csvMap = new Map(csvRecords.map((r) => [r.id, r]));

  const missingInCsv: string[] = [];
  const missingInJson: string[] = [];
  const discrepancies: FieldDiscrepancy[] = [];

  for (const [id, jsonRow] of jsonMap.entries()) {
    const csvRow = csvMap.get(id);
    if (!csvRow) {
      missingInCsv.push(id);
      continue;
    }

    const check = (
      field: string,
      jv: unknown,
      cv: unknown,
      equal: boolean,
    ): void => {
      if (!equal) {
        discrepancies.push({
          entity: "restaurant",
          id,
          field,
          jsonValue: jv,
          csvValue: cv,
        });
      }
    };

    check("name", jsonRow.name, csvRow.name, jsonRow.name === csvRow.name);
    check("city", jsonRow.city, csvRow.city, jsonRow.city === csvRow.city);
    check(
      "cuisine",
      jsonRow.cuisine,
      csvRow.cuisine,
      jsonRow.cuisine === csvRow.cuisine,
    );
    check(
      "description",
      jsonRow.description,
      csvRow.description,
      jsonRow.description === csvRow.description,
    );
    check(
      "latitude",
      jsonRow.latitude,
      csvRow.latitude,
      roundToScale(jsonRow.latitude, 7) === roundToScale(csvRow.latitude, 7),
    );
    check(
      "longitude",
      jsonRow.longitude,
      csvRow.longitude,
      roundToScale(jsonRow.longitude, 7) === roundToScale(csvRow.longitude, 7),
    );
    check(
      "rating",
      jsonRow.rating,
      csvRow.rating,
      roundToScale(jsonRow.rating, 2) === roundToScale(csvRow.rating, 2),
    );
    check(
      "open_hours",
      jsonRow.open_hours,
      csvRow.open_hours,
      jsonRow.open_hours.raw === csvRow.open_hours.raw,
    );
    check(
      "is_open",
      jsonRow.is_open,
      csvRow.is_open,
      jsonRow.is_open === csvRow.is_open,
    );
    check(
      "price_band",
      jsonRow.price_band,
      csvRow.price_band,
      jsonRow.price_band === csvRow.price_band,
    );
  }

  for (const id of csvMap.keys()) {
    if (!jsonMap.has(id)) {
      missingInJson.push(id);
    }
  }

  missingInCsv.sort();
  missingInJson.sort();

  const consistent =
    jsonRecords.length === csvRecords.length &&
    missingInCsv.length === 0 &&
    missingInJson.length === 0 &&
    discrepancies.length === 0;

  return {
    entity: "restaurant",
    consistent,
    jsonCount: jsonRecords.length,
    csvCount: csvRecords.length,
    missingInCsv,
    missingInJson,
    discrepancies,
  };
}

/**
 * Compares dishes parsed from JSON (canonical) against CSV (independent verification).
 * Allergens are compared as normalized sets (order-insensitive after normalization).
 */
export function compareDishes(
  jsonRecords: readonly NormalizedDish[],
  csvRecords: readonly NormalizedDish[],
): EntityConsistencyResult {
  const jsonMap = new Map(jsonRecords.map((d) => [d.id, d]));
  const csvMap = new Map(csvRecords.map((d) => [d.id, d]));

  const missingInCsv: string[] = [];
  const missingInJson: string[] = [];
  const discrepancies: FieldDiscrepancy[] = [];

  for (const [id, jsonRow] of jsonMap.entries()) {
    const csvRow = csvMap.get(id);
    if (!csvRow) {
      missingInCsv.push(id);
      continue;
    }

    const check = (
      field: string,
      jv: unknown,
      cv: unknown,
      equal: boolean,
    ): void => {
      if (!equal) {
        discrepancies.push({
          entity: "dish",
          id,
          field,
          jsonValue: jv,
          csvValue: cv,
        });
      }
    };

    check(
      "restaurant_id",
      jsonRow.restaurant_id,
      csvRow.restaurant_id,
      jsonRow.restaurant_id === csvRow.restaurant_id,
    );
    check("name", jsonRow.name, csvRow.name, jsonRow.name === csvRow.name);
    check(
      "veg_type",
      jsonRow.veg_type,
      csvRow.veg_type,
      jsonRow.veg_type === csvRow.veg_type,
    );
    check(
      "jain_friendly",
      jsonRow.jain_friendly,
      csvRow.jain_friendly,
      jsonRow.jain_friendly === csvRow.jain_friendly,
    );
    check(
      "spice_level",
      jsonRow.spice_level,
      csvRow.spice_level,
      jsonRow.spice_level === csvRow.spice_level,
    );
    check(
      "allergens",
      jsonRow.allergens,
      csvRow.allergens,
      compareSortedAllergens(jsonRow.allergens, csvRow.allergens),
    );
    check(
      "price",
      jsonRow.price,
      csvRow.price,
      roundToScale(jsonRow.price, 2) === roundToScale(csvRow.price, 2),
    );
    check(
      "prep_minutes",
      jsonRow.prep_minutes,
      csvRow.prep_minutes,
      jsonRow.prep_minutes === csvRow.prep_minutes,
    );
    check(
      "rating",
      jsonRow.rating,
      csvRow.rating,
      roundToScale(jsonRow.rating, 2) === roundToScale(csvRow.rating, 2),
    );
  }

  for (const id of csvMap.keys()) {
    if (!jsonMap.has(id)) {
      missingInJson.push(id);
    }
  }

  missingInCsv.sort();
  missingInJson.sort();

  const consistent =
    jsonRecords.length === csvRecords.length &&
    missingInCsv.length === 0 &&
    missingInJson.length === 0 &&
    discrepancies.length === 0;

  return {
    entity: "dish",
    consistent,
    jsonCount: jsonRecords.length,
    csvCount: csvRecords.length,
    missingInCsv,
    missingInJson,
    discrepancies,
  };
}

export function checkJsonCsvConsistency(
  jsonRestaurants: readonly NormalizedRestaurant[],
  csvRestaurants: readonly NormalizedRestaurant[],
  jsonDishes: readonly NormalizedDish[],
  csvDishes: readonly NormalizedDish[],
): ConsistencyReport {
  const restaurants = compareRestaurants(jsonRestaurants, csvRestaurants);
  const dishes = compareDishes(jsonDishes, csvDishes);
  return {
    consistent: restaurants.consistent && dishes.consistent,
    restaurants,
    dishes,
  };
}
