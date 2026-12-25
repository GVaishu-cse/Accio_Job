import { existsSync } from "node:fs";
import path from "node:path";
import {
  createDatabaseClient,
  disconnectDatabase,
} from "../client.js";
import {
  getDatasetPaths,
  getWorkspaceRoot,
  loadEnv,
  redactDatabaseUrl,
} from "../env.js";
import { checkDatabaseHealth } from "../health.js";

async function main(): Promise<void> {
  loadEnv();
  const root = getWorkspaceRoot();
  const envPath = path.join(root, ".env");
  const datasetPaths = getDatasetPaths();

  console.log("Twiggy Genie — Database Initialization Check");
  console.log(`Workspace root:   ${root}`);
  console.log(`.env present:     ${existsSync(envPath)}`);
  console.log(`DATABASE_URL:     ${redactDatabaseUrl(process.env.DATABASE_URL)}`);
  console.log(`Original dataset: ${datasetPaths.originalDir}`);

  if (!process.env.DATABASE_URL) {
    console.error(
      "ERROR: DATABASE_URL is not set. Copy .env.example to .env and configure your MySQL 8.4 connection.",
    );
    process.exitCode = 1;
    return;
  }

  const prisma = createDatabaseClient();
  try {
    const health = await checkDatabaseHealth(prisma);
    console.log(JSON.stringify(health, null, 2));
    if (!health.connected) {
      console.error(
        "ERROR: Unable to connect to MySQL. Start it with `docker compose up -d mysql` or verify DATABASE_URL.",
      );
      process.exitCode = 1;
      return;
    }
    if (!health.healthy) {
      console.log(
        "Database is reachable. Run `pnpm db:migrate:deploy` (or `pnpm db:migrate`) and then `pnpm db:seed`.",
      );
      process.exitCode = 1;
    }
  } finally {
    await disconnectDatabase(prisma);
  }
}

main().catch((err) => {
  console.error("db:init failed:", err);
  process.exitCode = 1;
});
