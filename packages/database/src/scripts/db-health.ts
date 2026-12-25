import { createDatabaseClient, disconnectDatabase } from "../client.js";
import { redactDatabaseUrl } from "../env.js";
import { checkDatabaseHealth } from "../health.js";

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  const prisma = createDatabaseClient();
  try {
    const report = await checkDatabaseHealth(prisma);
    console.log(
      JSON.stringify(
        {
          target: redactDatabaseUrl(url),
          ...report,
        },
        null,
        2,
      ),
    );
    if (!report.healthy) {
      process.exitCode = 1;
    }
  } finally {
    await disconnectDatabase(prisma);
  }
}

main().catch((err) => {
  console.error("db:health failed:", err);
  process.exitCode = 1;
});
