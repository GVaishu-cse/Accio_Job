import { createDatabaseClient, disconnectDatabase } from "../client.js";
import { getDatasetPaths, getDatasetVersion } from "../env.js";
import { seedDatabase } from "../ingestion/seed-database.js";

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const strictChecksum = args.has("--strict-checksum");
  const skipArtifacts = args.has("--skip-artifacts");

  const paths = getDatasetPaths();
  const datasetVersion = getDatasetVersion();
  const prisma = createDatabaseClient();

  try {
    console.log(`Seeding Twiggy Genie database (version: ${datasetVersion})...`);
    const result = await seedDatabase({
      prisma,
      originalDir: paths.originalDir,
      processedDir: paths.processedDir,
      evaluationDir: paths.evaluationDir,
      datasetVersion,
      strictChecksum,
      skipArtifacts,
    });

    console.log("Seed completed successfully:");
    console.log(
      JSON.stringify(
        {
          status: result.status,
          datasetVersion: result.datasetVersion,
          imported: result.imported,
          importIds: result.importIds.map((id) => id.toString()),
          consistency: {
            consistent: result.report.consistency.consistent,
            restaurantsDiscrepancies:
              result.report.consistency.restaurants.discrepancies.length,
            dishesDiscrepancies:
              result.report.consistency.dishes.discrepancies.length,
          },
          promptInjectionSamplesPreserved:
            result.report.statistics.potentialPromptInjectionCount,
        },
        null,
        2,
      ),
    );
  } finally {
    await disconnectDatabase(prisma);
  }
}

main().catch((err) => {
  console.error("db:seed failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
