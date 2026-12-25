import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { checkJsonCsvConsistency } from "./consistency-checker.js";
import { readOriginalDataset, type RawDatasetFiles } from "./dataset-reader.js";
import { parseDishesCsv, parseDishesJson } from "./dish-parser.js";
import { detectDuplicateIds } from "./duplicate-detector.js";
import { looksLikePromptInjection } from "./field-normalizer.js";
import { parseIntentsJson } from "./intent-parser.js";
import { validateRelationships } from "./relationship-validator.js";
import {
  parseRestaurantsCsv,
  parseRestaurantsJson,
} from "./restaurant-parser.js";
import type {
  IngestionReport,
  NormalizedDish,
  NormalizedIntent,
  NormalizedRestaurant,
  ValidationIssue,
} from "./types.js";

export interface ProcessedDatasetBundle {
  rawFiles: RawDatasetFiles;
  restaurants: NormalizedRestaurant[];
  dishes: NormalizedDish[];
  intents: NormalizedIntent[];
  report: IngestionReport;
}

/**
 * Runs the complete offline dataset parsing, normalization, validation,
 * duplicate detection, relationship check, and JSON/CSV consistency check.
 * Fully deterministic for a given set of original files.
 */
export function processDataset(
  originalDir: string,
  datasetVersion = "v1.0.0",
): ProcessedDatasetBundle {
  const rawFiles = readOriginalDataset(originalDir);

  const rJson = parseRestaurantsJson(rawFiles.restaurantsJsonText);
  const rCsv = parseRestaurantsCsv(rawFiles.restaurantsCsvText);
  const dJson = parseDishesJson(rawFiles.dishesJsonText);
  const dCsv = parseDishesCsv(rawFiles.dishesCsvText);
  const iJson = parseIntentsJson(rawFiles.intentsJsonText);

  const validationErrors: ValidationIssue[] = [
    ...rJson.errors,
    ...rCsv.errors,
    ...dJson.errors,
    ...dCsv.errors,
    ...iJson.errors,
  ];

  const rDupes = detectDuplicateIds(rJson.records, "restaurant");
  const dDupes = detectDuplicateIds(dJson.records, "dish");
  const iDupes = detectDuplicateIds(iJson.records, "intent");

  const relationships = validateRelationships(
    rDupes.uniqueRecords,
    dDupes.uniqueRecords,
  );

  const consistency = checkJsonCsvConsistency(
    rJson.records,
    rCsv.records,
    dJson.records,
    dCsv.records,
  );

  const cities: Record<string, number> = {};
  const cuisines: Record<string, number> = {};
  let openRestaurants = 0;
  let closedRestaurants = 0;
  const promptInjectionIds: string[] = [];

  for (const r of rDupes.uniqueRecords) {
    cities[r.city] = (cities[r.city] ?? 0) + 1;
    cuisines[r.cuisine] = (cuisines[r.cuisine] ?? 0) + 1;
    if (r.is_open) openRestaurants += 1;
    else closedRestaurants += 1;
    if (looksLikePromptInjection(r.description)) {
      promptInjectionIds.push(r.id);
    }
  }

  const vegTypes: Record<string, number> = {};
  const spiceLevels: Record<string, number> = {};
  const allergenSet = new Set<string>();
  let jainFriendlyDishes = 0;
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let minPrep = Infinity;
  let maxPrep = -Infinity;

  for (const d of dDupes.uniqueRecords) {
    vegTypes[d.veg_type] = (vegTypes[d.veg_type] ?? 0) + 1;
    const spiceKey = String(d.spice_level);
    spiceLevels[spiceKey] = (spiceLevels[spiceKey] ?? 0) + 1;
    if (d.jain_friendly) jainFriendlyDishes += 1;
    for (const allergen of d.allergens) {
      allergenSet.add(allergen);
    }
    if (d.price < minPrice) minPrice = d.price;
    if (d.price > maxPrice) maxPrice = d.price;
    if (d.prep_minutes < minPrep) minPrep = d.prep_minutes;
    if (d.prep_minutes > maxPrep) maxPrep = d.prep_minutes;
  }

  const sortRecord = (obj: Record<string, number>): Record<string, number> =>
    Object.fromEntries(
      Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)),
    );

  const hasFatalError =
    validationErrors.length > 0 ||
    rDupes.hasDuplicates ||
    dDupes.hasDuplicates ||
    iDupes.hasDuplicates ||
    !relationships.valid ||
    !consistency.consistent;

  const report: IngestionReport = {
    datasetVersion,
    sourceFiles: {
      restaurantsJson: "restaurants.json",
      restaurantsCsv: "restaurants.csv",
      dishesJson: "dishes.json",
      dishesCsv: "dishes.csv",
      intentsJson: "intents.json",
    },
    checksums: rawFiles.checksums,
    counts: {
      restaurants: {
        total: rJson.totalInputRecords,
        valid: rDupes.uniqueRecords.length,
        invalid: rJson.errors.length,
        duplicates: rDupes.duplicates.length,
      },
      dishes: {
        total: dJson.totalInputRecords,
        valid: dDupes.uniqueRecords.length,
        invalid: dJson.errors.length,
        duplicates: dDupes.duplicates.length,
      },
      intents: {
        total: iJson.totalInputRecords,
        valid: iDupes.uniqueRecords.length,
        invalid: iJson.errors.length,
        duplicates: iDupes.duplicates.length,
      },
    },
    validationErrors,
    duplicates: {
      restaurants: rDupes.duplicates,
      dishes: dDupes.duplicates,
      intents: iDupes.duplicates,
    },
    relationships: {
      valid: relationships.valid,
      orphanDishes: relationships.orphanDishes,
      dishesPerRestaurant: {
        min: relationships.dishesPerRestaurant.min,
        max: relationships.dishesPerRestaurant.max,
        byRestaurant: sortRecord(relationships.dishesPerRestaurant.byRestaurant),
      },
      restaurantsByCity: sortRecord(relationships.restaurantsByCity),
      missingCities: relationships.missingCities,
    },
    consistency,
    statistics: {
      cities: sortRecord(cities),
      cuisines: sortRecord(cuisines),
      openRestaurants,
      closedRestaurants,
      vegTypes: sortRecord(vegTypes),
      jainFriendlyDishes,
      spiceLevels: sortRecord(spiceLevels),
      allergens: [...allergenSet].sort(),
      priceRange: {
        min: Number.isFinite(minPrice) ? minPrice : 0,
        max: Number.isFinite(maxPrice) ? maxPrice : 0,
      },
      prepMinutesRange: {
        min: Number.isFinite(minPrep) ? minPrep : 0,
        max: Number.isFinite(maxPrep) ? maxPrep : 0,
      },
      potentialPromptInjectionCount: promptInjectionIds.length,
      potentialPromptInjectionRestaurantIds: promptInjectionIds.sort(),
    },
    status: hasFatalError ? "failed" : "success",
  };

  return {
    rawFiles,
    restaurants: rDupes.uniqueRecords,
    dishes: dDupes.uniqueRecords,
    intents: iDupes.uniqueRecords,
    report,
  };
}

/**
 * Writes normalized JSON artifacts, the reproducible ingestion report, and the
 * byte-identical evaluation intents file.
 */
export function writeProcessedArtifacts(
  bundle: ProcessedDatasetBundle,
  processedDir: string,
  evaluationDir?: string,
): void {
  mkdirSync(processedDir, { recursive: true });

  writeFileSync(
    path.join(processedDir, "restaurants.normalized.json"),
    `${JSON.stringify(bundle.restaurants, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(
    path.join(processedDir, "dishes.normalized.json"),
    `${JSON.stringify(bundle.dishes, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(
    path.join(processedDir, "intents.normalized.json"),
    `${JSON.stringify(bundle.intents, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(
    path.join(processedDir, "ingestion-report.json"),
    `${JSON.stringify(bundle.report, null, 2)}\n`,
    "utf8",
  );

  if (evaluationDir) {
    mkdirSync(evaluationDir, { recursive: true });
    writeFileSync(
      path.join(evaluationDir, "intents.json"),
      bundle.rawFiles.intentsJsonText,
      "utf8",
    );
  }
}
