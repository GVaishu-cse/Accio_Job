import { getDatasetPaths, getDatasetVersion } from "../env.js";
import { processDataset } from "../ingestion/ingestion-report.js";

function main(): void {
  const paths = getDatasetPaths();
  const version = getDatasetVersion();
  const bundle = processDataset(paths.originalDir, version);

  console.log(JSON.stringify(bundle.report.consistency, null, 2));
  if (!bundle.report.consistency.consistent) {
    process.exitCode = 1;
  }
}

main();
