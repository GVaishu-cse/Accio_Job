/**
 * Reproducible multi-scenario load-test runner for Twiggy Genie.
 * Uses Node.js built-in fetch (no external binary required).
 * Targets ONLY the local authorized development server (default http://localhost:3001).
 *
 * Usage: node scripts/load-test.mjs [--base http://localhost:3001] [--concurrency 10] [--requests 60]
 */
const args = process.argv.slice(2);
const readArg = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

const BASE = readArg("--base", "http://localhost:3001").replace(/\/+$/, "");
const CONCURRENCY = Number(readArg("--concurrency", "10"));
const REQUESTS_PER_SCENARIO = Number(readArg("--requests", "40"));

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

async function runScenario(name, fn, expectedStatus) {
  const latencies = [];
  let ok = 0;
  let errors = 0;
  let timeouts = 0;
  let cursor = 0;
  const startedAt = performance.now();

  async function worker() {
    while (cursor < REQUESTS_PER_SCENARIO) {
      const i = cursor++;
      const t0 = performance.now();
      try {
        const status = await fn(i);
        latencies.push(performance.now() - t0);
        if (expectedStatus(status)) ok += 1;
        else errors += 1;
      } catch (err) {
        latencies.push(performance.now() - t0);
        if (err && err.name === "TimeoutError") timeouts += 1;
        errors += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const totalSec = (performance.now() - startedAt) / 1000;
  const sorted = [...latencies].sort((a, b) => a - b);
  const avg = sorted.length
    ? Math.round((sorted.reduce((a, b) => a + b, 0) / sorted.length) * 100) / 100
    : 0;

  return {
    scenario: name,
    requests: REQUESTS_PER_SCENARIO,
    concurrency: CONCURRENCY,
    rps: Math.round((REQUESTS_PER_SCENARIO / totalSec) * 100) / 100,
    ok,
    errors,
    timeouts,
    errorRatePct: Math.round((errors / REQUESTS_PER_SCENARIO) * 10000) / 100,
    latencyMs: {
      avg,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
    },
  };
}

async function main() {
  const results = [];

  results.push(
    await runScenario(
      "A_restaurant_discovery",
      async () => {
        const r = await fetch(`${BASE}/api/restaurants?city=Bengaluru&isOpen=true&limit=20`, {
          signal: AbortSignal.timeout(5000),
        });
        await r.text();
        return r.status;
      },
      (s) => s === 200 || s === 429,
    ),
  );

  results.push(
    await runScenario(
      "B_menu_browsing",
      async () => {
        const r = await fetch(`${BASE}/api/restaurants/R001/menu?vegType=veg&maxPrice=350`, {
          signal: AbortSignal.timeout(5000),
        });
        await r.text();
        return r.status;
      },
      (s) => s === 200 || s === 429,
    ),
  );

  results.push(
    await runScenario(
      "C_mcp_unauthenticated_rejection",
      async () => {
        const r = await fetch(`${BASE}/mcp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
          signal: AbortSignal.timeout(5000),
        });
        await r.text();
        return r.status;
      },
      (s) => s === 401 || s === 429,
    ),
  );

  const metricsRes = await fetch(`${BASE}/metrics`);
  const serverMetrics = metricsRes.ok ? await metricsRes.json() : null;

  console.log(
    JSON.stringify(
      {
        base: BASE,
        concurrency: CONCURRENCY,
        requestsPerScenario: REQUESTS_PER_SCENARIO,
        timestamp: new Date().toISOString(),
        scenarios: results,
        serverMemoryMb: serverMetrics?.memoryMb ?? null,
        serverRateLimited429: serverMetrics?.rateLimited429 ?? null,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("Load test failed:", err);
  process.exit(1);
});
