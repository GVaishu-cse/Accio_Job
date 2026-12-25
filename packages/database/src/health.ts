import type { PrismaClient } from "@prisma/client";

export const REQUIRED_TABLES = [
  "restaurants",
  "dishes",
  "evaluation_intents",
  "dataset_imports",
  "users",
  "user_profiles",
  "addresses",
  "refresh_tokens",
  "carts",
  "cart_items",
  "order_confirmations",
  "orders",
  "order_items",
  "order_status_history",
  "order_cancellations",
  "conversations",
  "conversation_messages",
  "agent_usage_records",
  "notifications",
  "evaluation_runs",
  "evaluation_case_results",
  "evaluation_tool_traces",
  "evaluation_violations",
] as const;

export interface DatabaseHealthReport {
  healthy: boolean;
  connected: boolean;
  mysqlVersion: string | null;
  databaseName: string | null;
  charset: string | null;
  collation: string | null;
  requiredTables: Record<string, boolean>;
  appliedMigrations: string[];
  counts: {
    restaurants: number | null;
    dishes: number | null;
    evaluationIntents: number | null;
    datasetImports: number | null;
    users: number | null;
    userProfiles: number | null;
    addresses: number | null;
    refreshTokens: number | null;
    carts: number | null;
    cartItems: number | null;
    orders: number | null;
    orderConfirmations: number | null;
    conversations: number | null;
  };
  errors: string[];
  checkedAt: string;
}

export async function checkDatabaseHealth(
  prisma: PrismaClient,
): Promise<DatabaseHealthReport> {
  const errors: string[] = [];
  const requiredTables: Record<string, boolean> = {};
  for (const table of REQUIRED_TABLES) {
    requiredTables[table] = false;
  }

  const report: DatabaseHealthReport = {
    healthy: false,
    connected: false,
    mysqlVersion: null,
    databaseName: null,
    charset: null,
    collation: null,
    requiredTables,
    appliedMigrations: [],
    counts: {
      restaurants: null,
      dishes: null,
      evaluationIntents: null,
      datasetImports: null,
      users: null,
      userProfiles: null,
      addresses: null,
      refreshTokens: null,
      carts: null,
      cartItems: null,
      orders: null,
      orderConfirmations: null,
      conversations: null,
    },
    errors,
    checkedAt: new Date().toISOString(),
  };

  try {
    const infoRows = await prisma.$queryRaw<
      Array<{
        version: string;
        dbName: string | null;
        charset: string | null;
        collation: string | null;
      }>
    >`
      SELECT
        VERSION() AS version,
        DATABASE() AS dbName,
        @@character_set_database AS charset,
        @@collation_database AS collation
    `;
    report.connected = true;
    const info = infoRows[0];
    if (info) {
      report.mysqlVersion = info.version;
      report.databaseName = info.dbName;
      report.charset = info.charset;
      report.collation = info.collation;
    }
  } catch (err) {
    errors.push(
      `Connection failed: ${err instanceof Error ? err.message : String(err)}`,
    );
    return report;
  }

  try {
    const tableRows = await prisma.$queryRaw<Array<{ tableName: string }>>`
      SELECT TABLE_NAME AS tableName
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
    `;
    const existing = new Set(tableRows.map((row) => row.tableName.toLowerCase()));
    for (const required of REQUIRED_TABLES) {
      const present = existing.has(required);
      report.requiredTables[required] = present;
      if (!present) {
        errors.push(`Missing required table: ${required}`);
      }
    }

    if (existing.has("_prisma_migrations")) {
      const migrationRows = await prisma.$queryRaw<
        Array<{ migrationName: string; finishedAt: Date | null }>
      >`
        SELECT
          migration_name AS migrationName,
          finished_at AS finishedAt
        FROM _prisma_migrations
        WHERE rolled_back_at IS NULL
        ORDER BY started_at ASC
      `;
      report.appliedMigrations = migrationRows
        .filter((row) => row.finishedAt !== null)
        .map((row) => row.migrationName);
      if (report.appliedMigrations.length === 0) {
        errors.push("No completed Prisma migrations found in _prisma_migrations.");
      }
    } else {
      errors.push("Prisma migrations table (_prisma_migrations) does not exist.");
    }

    if (report.requiredTables.restaurants) {
      report.counts.restaurants = await prisma.restaurant.count();
    }
    if (report.requiredTables.dishes) {
      report.counts.dishes = await prisma.dish.count();
    }
    if (report.requiredTables.evaluation_intents) {
      report.counts.evaluationIntents = await prisma.evaluationIntent.count();
    }
    if (report.requiredTables.dataset_imports) {
      report.counts.datasetImports = await prisma.datasetImport.count();
    }
    if (report.requiredTables.users) {
      report.counts.users = await prisma.user.count();
    }
    if (report.requiredTables.user_profiles) {
      report.counts.userProfiles = await prisma.userProfile.count();
    }
    if (report.requiredTables.addresses) {
      report.counts.addresses = await prisma.address.count();
    }
    if (report.requiredTables.refresh_tokens) {
      report.counts.refreshTokens = await prisma.refreshToken.count();
    }
    if (report.requiredTables.carts) {
      report.counts.carts = await prisma.cart.count();
    }
    if (report.requiredTables.cart_items) {
      report.counts.cartItems = await prisma.cartItem.count();
    }
    if (report.requiredTables.orders) {
      report.counts.orders = await prisma.order.count();
    }
    if (report.requiredTables.order_confirmations) {
      report.counts.orderConfirmations = await prisma.orderConfirmation.count();
    }
    if (report.requiredTables.conversations) {
      report.counts.conversations = await prisma.conversation.count();
    }
  } catch (err) {
    errors.push(
      `Schema inspection failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  report.healthy = report.connected && errors.length === 0;
  return report;
}
