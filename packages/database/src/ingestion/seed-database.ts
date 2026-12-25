import { Prisma, type PrismaClient } from "@prisma/client";
import { checkDatabaseHealth } from "../health.js";
import {
  processDataset,
  writeProcessedArtifacts,
  type ProcessedDatasetBundle,
} from "./ingestion-report.js";
import type { IngestionReport } from "./types.js";

export interface SeedOptions {
  prisma: PrismaClient;
  originalDir: string;
  processedDir?: string;
  evaluationDir?: string;
  datasetVersion?: string;
  /**
   * Batch size for bounded transactional writes.
   */
  restaurantBatchSize?: number;
  dishBatchSize?: number;
  intentBatchSize?: number;
  /**
   * Re-import policy:
   * - If true, rejects seeding when a previous successful import for the same
   *   datasetVersion + recordType exists with a DIFFERENT source checksum.
   * - Defaults to false (idempotent upsert updating changed rows).
   */
  strictChecksum?: boolean;
  /**
   * When true, skips writing processed artifact files to disk.
   */
  skipArtifacts?: boolean;
}

export interface SeedResult {
  status: "success";
  datasetVersion: string;
  imported: {
    restaurants: number;
    dishes: number;
    intents: number;
  };
  skippedUnchanged: boolean;
  importIds: bigint[];
  report: IngestionReport;
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  if (size <= 0) {
    throw new Error(`Batch size must be positive, received ${size}`);
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function toJsonValue(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

async function recordFailedImportBestEffort(
  prisma: PrismaClient,
  datasetVersion: string,
  bundle: ProcessedDatasetBundle | null,
  startedAt: Date,
  error: unknown,
): Promise<void> {
  try {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.datasetImport.create({
      data: {
        datasetVersion,
        sourceFilename: "restaurants.json,dishes.json,intents.json",
        recordType: "full_dataset",
        totalRecords: bundle
          ? bundle.report.counts.restaurants.total +
            bundle.report.counts.dishes.total +
            bundle.report.counts.intents.total
          : 0,
        successfulRecords: 0,
        failedRecords: bundle
          ? bundle.report.validationErrors.length || 1
          : 1,
        status: "FAILED",
        checksum: bundle?.rawFiles.checksums.restaurantsJson ?? "unavailable",
        startedAt,
        completedAt: new Date(),
        errorReport: toJsonValue({
          error: message,
          validationErrors: bundle?.report.validationErrors ?? [],
          duplicates: bundle?.report.duplicates ?? null,
          orphanDishes: bundle?.report.relationships.orphanDishes ?? [],
          consistencyDiscrepancies: {
            restaurants:
              bundle?.report.consistency.restaurants.discrepancies.length ?? 0,
            dishes:
              bundle?.report.consistency.dishes.discrepancies.length ?? 0,
          },
        }),
      },
    });
  } catch {
    // Do not mask the primary ingestion failure if recording the failure audit row fails.
  }
}

/**
 * Production-grade, idempotent, transactional seeding engine for Twiggy Genie.
 *
 * Steps:
 * 1. Verify MySQL connectivity and required migrations.
 * 2. Read, parse, normalize, validate, duplicate-check, FK-check, and JSON/CSV compare.
 * 3. Enforce checksum drift policy if strictChecksum is enabled.
 * 4. Persist normalized artifacts (unless skipArtifacts is set).
 * 5. Inside a single database transaction with bounded batches, upsert restaurants,
 *    dishes, evaluation intents, and dataset_imports audit rows.
 * 6. On any failure, roll back all database changes and record a FAILED audit row.
 */
export async function seedDatabase(options: SeedOptions): Promise<SeedResult> {
  const {
    prisma,
    originalDir,
    processedDir,
    evaluationDir,
    datasetVersion = "v1.0.0",
    restaurantBatchSize = 60,
    dishBatchSize = 250,
    intentBatchSize = 40,
    strictChecksum = false,
    skipArtifacts = false,
  } = options;

  const startedAt = new Date();

  // 1. Verify MySQL connectivity and applied migrations before doing any work.
  const health = await checkDatabaseHealth(prisma);
  if (!health.connected) {
    throw new Error(
      `Cannot seed database — MySQL connection failed: ${health.errors.join("; ")}`,
    );
  }
  if (!health.healthy) {
    throw new Error(
      `Cannot seed database — schema/migrations not ready: ${health.errors.join("; ")}`,
    );
  }

  // 2. Parse, validate, normalize, detect duplicates, verify FKs & JSON/CSV consistency.
  let bundle: ProcessedDatasetBundle | null = null;
  try {
    bundle = processDataset(originalDir, datasetVersion);

    if (bundle.report.status !== "success") {
      const reasons: string[] = [];
      if (bundle.report.validationErrors.length > 0) {
        reasons.push(
          `${bundle.report.validationErrors.length} validation error(s)`,
        );
      }
      if (bundle.report.duplicates.restaurants.length > 0) {
        reasons.push(
          `${bundle.report.duplicates.restaurants.length} duplicate restaurant ID(s)`,
        );
      }
      if (bundle.report.duplicates.dishes.length > 0) {
        reasons.push(
          `${bundle.report.duplicates.dishes.length} duplicate dish ID(s)`,
        );
      }
      if (bundle.report.duplicates.intents.length > 0) {
        reasons.push(
          `${bundle.report.duplicates.intents.length} duplicate intent ID(s)`,
        );
      }
      if (!bundle.report.relationships.valid) {
        reasons.push(
          `${bundle.report.relationships.orphanDishes.length} orphan dish FK reference(s)`,
        );
      }
      if (!bundle.report.consistency.consistent) {
        reasons.push("JSON vs CSV consistency discrepancies detected");
      }
      throw new Error(`Dataset validation failed: ${reasons.join(", ")}.`);
    }

    // 3. Enforce re-import checksum policy.
    if (strictChecksum) {
      const checks: Array<{ recordType: string; checksum: string }> = [
        {
          recordType: "restaurant",
          checksum: bundle.rawFiles.checksums.restaurantsJson,
        },
        {
          recordType: "dish",
          checksum: bundle.rawFiles.checksums.dishesJson,
        },
        {
          recordType: "intent",
          checksum: bundle.rawFiles.checksums.intentsJson,
        },
      ];
      for (const check of checks) {
        const lastSuccess = await prisma.datasetImport.findFirst({
          where: {
            datasetVersion,
            recordType: check.recordType,
            status: "SUCCESS",
          },
          orderBy: { id: "desc" },
        });
        if (lastSuccess && lastSuccess.checksum !== check.checksum) {
          throw new Error(
            `Checksum mismatch for ${check.recordType} (${datasetVersion}): ` +
              `previous=${lastSuccess.checksum}, current=${check.checksum}. ` +
              "Bump DATASET_VERSION or re-run without --strict-checksum to intentionally re-import.",
          );
        }
      }
    }

    // 4. Write reproducible processed dataset artifacts.
    if (!skipArtifacts && processedDir) {
      writeProcessedArtifacts(bundle, processedDir, evaluationDir);
    }

    // 5. Execute all writes inside a single transaction with bounded batches.
    const verifiedBundle = bundle;
    const importIds = await prisma.$transaction(
      async (tx) => {
        // Restaurants (upsert preserves original IDs and avoids duplicates).
        for (const batch of chunkArray(
          verifiedBundle.restaurants,
          restaurantBatchSize,
        )) {
          for (const r of batch) {
            await tx.restaurant.upsert({
              where: { id: r.id },
              create: {
                id: r.id,
                name: r.name,
                city: r.city,
                cuisine: r.cuisine,
                description: r.description,
                latitude: new Prisma.Decimal(r.latitude.toFixed(7)),
                longitude: new Prisma.Decimal(r.longitude.toFixed(7)),
                rating: new Prisma.Decimal(r.rating.toFixed(2)),
                openHours: toJsonValue(r.open_hours),
                isOpen: r.is_open,
                priceBand: r.price_band,
              },
              update: {
                name: r.name,
                city: r.city,
                cuisine: r.cuisine,
                description: r.description,
                latitude: new Prisma.Decimal(r.latitude.toFixed(7)),
                longitude: new Prisma.Decimal(r.longitude.toFixed(7)),
                rating: new Prisma.Decimal(r.rating.toFixed(2)),
                openHours: toJsonValue(r.open_hours),
                isOpen: r.is_open,
                priceBand: r.price_band,
              },
            });
          }
        }

        // Dishes (bounded batches; FK references already verified).
        for (const batch of chunkArray(verifiedBundle.dishes, dishBatchSize)) {
          for (const d of batch) {
            await tx.dish.upsert({
              where: { id: d.id },
              create: {
                id: d.id,
                restaurantId: d.restaurant_id,
                name: d.name,
                vegType: d.veg_type,
                jainFriendly: d.jain_friendly,
                spiceLevel: d.spice_level,
                allergens: toJsonValue(d.allergens),
                price: new Prisma.Decimal(d.price.toFixed(2)),
                prepMinutes: d.prep_minutes,
                rating: new Prisma.Decimal(d.rating.toFixed(2)),
              },
              update: {
                restaurantId: d.restaurant_id,
                name: d.name,
                vegType: d.veg_type,
                jainFriendly: d.jain_friendly,
                spiceLevel: d.spice_level,
                allergens: toJsonValue(d.allergens),
                price: new Prisma.Decimal(d.price.toFixed(2)),
                prepMinutes: d.prep_minutes,
                rating: new Prisma.Decimal(d.rating.toFixed(2)),
              },
            });
          }
        }

        // Evaluation intents (preserve all 40 IDs, profiles, request texts & expected outcomes).
        for (const batch of chunkArray(
          verifiedBundle.intents,
          intentBatchSize,
        )) {
          for (const intent of batch) {
            await tx.evaluationIntent.upsert({
              where: { id: intent.id },
              create: {
                id: intent.id,
                profile: toJsonValue(intent.profile),
                requestText: intent.request_text,
                expectedOutcome: toJsonValue(intent.expected_outcome),
              },
              update: {
                profile: toJsonValue(intent.profile),
                requestText: intent.request_text,
                expectedOutcome: toJsonValue(intent.expected_outcome),
              },
            });
          }
        }

        const completedAt = new Date();
        const rLog = await tx.datasetImport.create({
          data: {
            datasetVersion,
            sourceFilename: "restaurants.json",
            recordType: "restaurant",
            totalRecords: verifiedBundle.report.counts.restaurants.total,
            successfulRecords: verifiedBundle.restaurants.length,
            failedRecords: 0,
            status: "SUCCESS",
            checksum: verifiedBundle.rawFiles.checksums.restaurantsJson,
            startedAt,
            completedAt,
            errorReport: toJsonValue({ errors: [] }),
          },
        });
        const dLog = await tx.datasetImport.create({
          data: {
            datasetVersion,
            sourceFilename: "dishes.json",
            recordType: "dish",
            totalRecords: verifiedBundle.report.counts.dishes.total,
            successfulRecords: verifiedBundle.dishes.length,
            failedRecords: 0,
            status: "SUCCESS",
            checksum: verifiedBundle.rawFiles.checksums.dishesJson,
            startedAt,
            completedAt,
            errorReport: toJsonValue({ errors: [] }),
          },
        });
        const iLog = await tx.datasetImport.create({
          data: {
            datasetVersion,
            sourceFilename: "intents.json",
            recordType: "intent",
            totalRecords: verifiedBundle.report.counts.intents.total,
            successfulRecords: verifiedBundle.intents.length,
            failedRecords: 0,
            status: "SUCCESS",
            checksum: verifiedBundle.rawFiles.checksums.intentsJson,
            startedAt,
            completedAt,
            errorReport: toJsonValue({ errors: [] }),
          },
        });

        return [rLog.id, dLog.id, iLog.id];
      },
      {
        maxWait: 15000,
        timeout: 120000,
      },
    );

    return {
      status: "success",
      datasetVersion,
      imported: {
        restaurants: verifiedBundle.restaurants.length,
        dishes: verifiedBundle.dishes.length,
        intents: verifiedBundle.intents.length,
      },
      skippedUnchanged: false,
      importIds,
      report: verifiedBundle.report,
    };
  } catch (err) {
    await recordFailedImportBestEffort(
      prisma,
      datasetVersion,
      bundle,
      startedAt,
      err,
    );
    throw err;
  }
}
