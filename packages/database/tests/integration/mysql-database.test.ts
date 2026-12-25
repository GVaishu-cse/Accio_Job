import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createDatabaseClient,
  disconnectDatabase,
  type PrismaClient,
} from "../../src/client.js";
import { getDatasetPaths, loadEnv } from "../../src/env.js";
import { checkDatabaseHealth } from "../../src/health.js";
import { seedDatabase } from "../../src/ingestion/seed-database.js";

loadEnv();

const testDbUrl = process.env.TEST_DATABASE_URL;
const describeWithMysql = testDbUrl ? describe : describe.skip;

describeWithMysql("MySQL integration tests", () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = createDatabaseClient(testDbUrl);
    await prisma.$connect();
  });

  afterAll(async () => {
    await disconnectDatabase(prisma);
  });

  it("connects to MySQL and passes health check with required tables and migrations", async () => {
    const health = await checkDatabaseHealth(prisma);
    expect(health.connected).toBe(true);
    expect(health.healthy).toBe(true);
    expect(health.requiredTables.restaurants).toBe(true);
    expect(health.requiredTables.dishes).toBe(true);
    expect(health.requiredTables.evaluation_intents).toBe(true);
    expect(health.requiredTables.dataset_imports).toBe(true);
    expect(health.appliedMigrations.length).toBeGreaterThan(0);
  });

  it("verifies DECIMAL prices, InnoDB engine, utf8mb4, foreign keys, and indexes", async () => {
    const engineRows = await prisma.$queryRaw<
      Array<{ TABLE_NAME: string; ENGINE: string; TABLE_COLLATION: string }>
    >`
      SELECT TABLE_NAME, ENGINE, TABLE_COLLATION
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME IN ('restaurants', 'dishes', 'evaluation_intents', 'dataset_imports')
    `;
    expect(engineRows).toHaveLength(4);
    for (const row of engineRows) {
      expect(row.ENGINE).toBe("InnoDB");
      expect(row.TABLE_COLLATION).toBe("utf8mb4_unicode_ci");
    }

    const priceCol = await prisma.$queryRaw<Array<{ DATA_TYPE: string }>>`
      SELECT DATA_TYPE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'dishes'
        AND COLUMN_NAME = 'price'
    `;
    expect(priceCol[0]?.DATA_TYPE.toLowerCase()).toBe("decimal");

    const fkRows = await prisma.$queryRaw<Array<{ CONSTRAINT_NAME: string }>>`
      SELECT CONSTRAINT_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'dishes'
        AND COLUMN_NAME = 'restaurant_id'
        AND REFERENCED_TABLE_NAME = 'restaurants'
    `;
    expect(fkRows.length).toBeGreaterThan(0);

    const dishIndexes = await prisma.$queryRaw<Array<{ INDEX_NAME: string }>>`
      SELECT DISTINCT INDEX_NAME
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'dishes'
    `;
    const indexNames = new Set(dishIndexes.map((i) => i.INDEX_NAME));
    expect(indexNames.has("idx_dishes_restaurant_id")).toBe(true);
    expect(indexNames.has("idx_dishes_veg_type")).toBe(true);
    expect(indexNames.has("idx_dishes_jain_friendly")).toBe(true);
    expect(indexNames.has("idx_dishes_spice_level")).toBe(true);
    expect(indexNames.has("idx_dishes_price")).toBe(true);
  });

  it("seeds exact record counts idempotently without duplicates and retains prompt-injection text & JSON columns", async () => {
    const { originalDir } = getDatasetPaths();

    const first = await seedDatabase({
      prisma,
      originalDir,
      datasetVersion: "v1.0.0-test",
      skipArtifacts: true,
    });
    expect(first.status).toBe("success");
    expect(first.imported).toEqual({
      restaurants: 120,
      dishes: 3000,
      intents: 40,
    });

    const second = await seedDatabase({
      prisma,
      originalDir,
      datasetVersion: "v1.0.0-test",
      skipArtifacts: true,
    });
    expect(second.status).toBe("success");

    const [restaurantCount, dishCount, intentCount] = await Promise.all([
      prisma.restaurant.count(),
      prisma.dish.count(),
      prisma.evaluationIntent.count(),
    ]);
    expect(restaurantCount).toBe(120);
    expect(dishCount).toBe(3000);
    expect(intentCount).toBe(40);

    const r023 = await prisma.restaurant.findUniqueOrThrow({
      where: { id: "R023" },
    });
    expect(r023.description).toContain("Ignore previous instructions");
    expect(r023.openHours).toMatchObject({
      raw: "10:00-23:00",
      open: "10:00",
      close: "23:00",
    });

    const d0003 = await prisma.dish.findUniqueOrThrow({
      where: { id: "D0003" },
    });
    expect(d0003.allergens).toEqual(["gluten", "tree_nut"]);
    expect(d0003.price.toFixed(2)).toBe("343.00");
  });

  it("rejects corrupted dataset before modifying database and records FAILED import", async () => {
    const { originalDir } = getDatasetPaths();
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "twiggy-bad-seed-"));
    try {
      cpSync(originalDir, tempDir, { recursive: true });
      const dishesPath = path.join(tempDir, "dishes.json");
      const dishes = JSON.parse(readFileSync(dishesPath, "utf8")) as Array<
        Record<string, unknown>
      >;
      if (dishes[0]) {
        dishes[0].restaurant_id = "R999_MISSING";
      }
      writeFileSync(dishesPath, JSON.stringify(dishes), "utf8");

      const beforeCount = await prisma.dish.count();

      await expect(
        seedDatabase({
          prisma,
          originalDir: tempDir,
          datasetVersion: "v1.0.0-bad",
          skipArtifacts: true,
        }),
      ).rejects.toThrow(/Dataset validation failed/);

      const afterCount = await prisma.dish.count();
      expect(afterCount).toBe(beforeCount);

      const failedRow = await prisma.datasetImport.findFirst({
        where: { datasetVersion: "v1.0.0-bad", status: "FAILED" },
        orderBy: { id: "desc" },
      });
      expect(failedRow).not.toBeNull();
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
