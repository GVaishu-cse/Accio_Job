import { createDatabaseClient, disconnectDatabase } from "../client.js";

function formatExplain(rows: Array<Record<string, unknown>>): string {
  return JSON.stringify(
    rows,
    (_key, value: unknown) =>
      typeof value === "bigint" ? value.toString() : value,
    2,
  );
}

async function main(): Promise<void> {
  const prisma = createDatabaseClient();
  try {
    console.log("=== EXPLAIN: Open restaurants in Bengaluru ordered by rating ===");
    const q1 = await prisma.$queryRaw<Array<Record<string, unknown>>>`
      EXPLAIN
      SELECT id, name, city, cuisine, rating, is_open, price_band
      FROM restaurants
      WHERE city = 'Bengaluru' AND is_open = 1
      ORDER BY rating DESC
      LIMIT 20
    `;
    console.log(formatExplain(q1));

    console.log("\n=== EXPLAIN: Veg dishes for R001 under price 350 ===");
    const q2 = await prisma.$queryRaw<Array<Record<string, unknown>>>`
      EXPLAIN
      SELECT id, restaurant_id, name, veg_type, jain_friendly, spice_level, price, rating
      FROM dishes
      WHERE restaurant_id = 'R001' AND veg_type = 'veg' AND price <= 350.00
      ORDER BY price ASC
    `;
    console.log(formatExplain(q2));

    console.log("\n=== EXPLAIN: Jain-friendly dishes with spice_level <= 2 ===");
    const q3 = await prisma.$queryRaw<Array<Record<string, unknown>>>`
      EXPLAIN
      SELECT id, restaurant_id, name, spice_level, price, rating
      FROM dishes
      WHERE jain_friendly = 1 AND spice_level <= 2
      ORDER BY rating DESC
      LIMIT 25
    `;
    console.log(formatExplain(q3));

    console.log("\n=== EXPLAIN: Restaurants by cuisine ===");
    const q4 = await prisma.$queryRaw<Array<Record<string, unknown>>>`
      EXPLAIN
      SELECT id, name, city, cuisine, rating
      FROM restaurants
      WHERE cuisine = 'South Indian'
    `;
    console.log(formatExplain(q4));
  } finally {
    await disconnectDatabase(prisma);
  }
}

main().catch((err) => {
  console.error("db:explain failed:", err);
  process.exitCode = 1;
});
