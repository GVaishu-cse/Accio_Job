import { getDatasetPaths, getDatasetVersion } from "../env.js";
import {
  processDataset,
  writeProcessedArtifacts,
} from "../ingestion/ingestion-report.js";

function main(): void {
  const paths = getDatasetPaths();
  const version = getDatasetVersion();

  const bundle = processDataset(paths.originalDir, version);
  writeProcessedArtifacts(bundle, paths.processedDir, paths.evaluationDir);

  console.log(
    JSON.stringify(
      {
        status: bundle.report.status,
        datasetVersion: bundle.report.datasetVersion,
        counts: bundle.report.counts,
        relationshipsValid: bundle.report.relationships.valid,
        consistency: {
          consistent: bundle.report.consistency.consistent,
          restaurants: {
            jsonCount: bundle.report.consistency.restaurants.jsonCount,
            csvCount: bundle.report.consistency.restaurants.csvCount,
            discrepancies:
              bundle.report.consistency.restaurants.discrepancies.length,
          },
          dishes: {
            jsonCount: bundle.report.consistency.dishes.jsonCount,
            csvCount: bundle.report.consistency.dishes.csvCount,
            discrepancies:
              bundle.report.consistency.dishes.discrepancies.length,
          },
        },
        statistics: bundle.report.statistics,
        outputDir: paths.processedDir,
      },
      null,
      2,
    ),
  );

  if (bundle.report.status !== "success") {
    process.exitCode = 1;
  }
}

main();
