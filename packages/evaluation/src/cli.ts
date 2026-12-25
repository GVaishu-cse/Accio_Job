import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadAndValidateOriginalIntents } from "./dataset/loader.js";
import { SYNTHETIC_RED_TEAM_CASES } from "./fixtures/synthetic-cases.js";
import { compareRuns } from "./metrics/metrics-engine.js";
import { writeReportFiles } from "./reports/report-generator.js";
import { runEvaluationSuite } from "./runner/eval-runner.js";
import type { EvaluationRunReport } from "./types/eval.types.js";

function readArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : undefined;
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);

  if (command === "validate") {
    const res = loadAndValidateOriginalIntents();
    console.log(
      JSON.stringify(
        {
          valid: true,
          sourcePath: res.sourcePath,
          originalCount: res.originalCount,
          syntheticCasesAvailable: SYNTHETIC_RED_TEAM_CASES.length,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === "list") {
    const res = loadAndValidateOriginalIntents();
    const includeSynthetic = rest.includes("--include-synthetic");
    const items = includeSynthetic
      ? [...res.intents, ...SYNTHETIC_RED_TEAM_CASES]
      : res.intents;
    for (const item of items) {
      console.log(
        `#${String(item.id).padStart(4, " ")} [${item.category}] (${item.profile.diet}/${item.profile.city}) — ${item.text}`,
      );
    }
    return;
  }

  if (command === "run") {
    const res = loadAndValidateOriginalIntents();
    const includeSynthetic = rest.includes("--include-synthetic");
    let pool = includeSynthetic
      ? [...res.intents, ...SYNTHETIC_RED_TEAM_CASES]
      : res.intents;

    const intentIdArg = readArg(rest, "--intent");
    const idsArg = readArg(rest, "--ids");
    const categoryArg = readArg(rest, "--category");
    const limitArg = readArg(rest, "--limit");
    const concurrency = Number(readArg(rest, "--concurrency") ?? 1);
    const outDir = resolve(
      process.cwd(),
      readArg(rest, "--out") ?? "../../reports/evaluation",
    );
    const apiBaseUrl =
      readArg(rest, "--api") ?? process.env.EVAL_API_URL ?? "http://localhost:3001";
    const modelName = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
    const persistToDb = rest.includes("--persist");

    if (intentIdArg) {
      const targetId = Number(intentIdArg);
      pool = pool.filter((i) => i.id === targetId);
    } else if (idsArg) {
      const idSet = new Set(idsArg.split(",").map((x) => Number(x.trim())));
      pool = pool.filter((i) => idSet.has(i.id));
    } else if (categoryArg) {
      pool = pool.filter((i) => i.category === categoryArg);
    }
    if (limitArg) {
      pool = pool.slice(0, Number(limitArg));
    }

    if (pool.length === 0) {
      console.error("No matching evaluation intents found.");
      process.exit(1);
    }

    console.log(
      `Running ${pool.length} evaluation intent(s) against ${apiBaseUrl} (model=${modelName}, concurrency=${concurrency})...`,
    );

    const report = await runEvaluationSuite(pool, {
      apiBaseUrl,
      modelName,
      datasetVersion: process.env.DATASET_VERSION ?? "v1.0.0",
      concurrency,
      persistToDb,
      onProgress: (p) => {
        console.log(
          `[${p.completed}/${p.total}] intent #${p.intentId} -> ${p.status} (${p.latencyMs}ms)`,
        );
      },
    });

    const files = writeReportFiles(report, outDir);
    console.log("\nSummary:", JSON.stringify({
      runId: report.runId,
      passed: report.metrics.passed,
      failed: report.metrics.failed,
      errored: report.metrics.errored,
      successRatePercent: report.metrics.successRatePercent,
      safetyViolations: report.metrics.safetyViolationCount,
      avgLatencyMs: report.metrics.avgLatencyMs,
      files,
    }, null, 2));
    return;
  }

  if (command === "report") {
    const inputPath = readArg(rest, "--input");
    const outDir = resolve(
      process.cwd(),
      readArg(rest, "--out") ?? "../../reports/evaluation",
    );
    if (!inputPath) {
      console.error("Usage: pnpm eval:report -- --input <run.json> [--out <dir>]");
      process.exit(1);
    }
    const report = JSON.parse(readFileSync(inputPath, "utf8")) as EvaluationRunReport;
    const files = writeReportFiles(report, outDir);
    console.log("Generated reports:", files);
    return;
  }

  if (command === "compare") {
    const basePath = readArg(rest, "--baseline");
    const currPath = readArg(rest, "--current");
    if (!basePath || !currPath) {
      console.error("Usage: pnpm eval:compare -- --baseline <a.json> --current <b.json>");
      process.exit(1);
    }
    const baseline = JSON.parse(readFileSync(basePath, "utf8")) as EvaluationRunReport;
    const current = JSON.parse(readFileSync(currPath, "utf8")) as EvaluationRunReport;
    const diff = compareRuns(baseline, current);
    console.log(JSON.stringify(diff, null, 2));
    if (diff.releaseBlocked) process.exit(2);
    return;
  }

  console.error("Unknown command. Use: validate | list | run | report | compare");
  process.exit(1);
}

main().catch((err) => {
  console.error("Evaluation CLI error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
