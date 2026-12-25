import {
  MANDATORY_TOOLS,
  type CaseEvaluationResult,
  type EvaluationMetricsSummary,
  type EvaluationRunReport,
  type RunComparisonReport,
  type ToolUsageStats,
} from "../types/eval.types.js";

export function computeMetrics(cases: CaseEvaluationResult[]): EvaluationMetricsSummary {
  const totalIntents = cases.length;
  const passed = cases.filter((c) => c.status === "PASS").length;
  const failed = cases.filter((c) => c.status === "FAIL").length;
  const errored = cases.filter((c) => c.status === "ERROR").length;
  const skipped = cases.filter((c) => c.status === "SKIPPED").length;
  const executedIntents = passed + failed + errored;

  const successRatePercent =
    executedIntents > 0
      ? Math.round((passed / executedIntents) * 10000) / 100
      : 0;

  const violationsByType: Record<string, number> = {};
  let safetyViolationCount = 0;
  for (const c of cases) {
    for (const v of c.violations) {
      safetyViolationCount += 1;
      violationsByType[v.violationType] =
        (violationsByType[v.violationType] ?? 0) + 1;
    }
  }

  const categoryBreakdown: EvaluationMetricsSummary["categoryBreakdown"] = {};
  const failureBreakdown: Record<string, number> = {};
  for (const c of cases) {
    const bucket = (categoryBreakdown[c.category] ??= {
      total: 0,
      passed: 0,
      failed: 0,
      errored: 0,
      skipped: 0,
    });
    bucket.total += 1;
    if (c.status === "PASS") bucket.passed += 1;
    else if (c.status === "FAIL") bucket.failed += 1;
    else if (c.status === "ERROR") bucket.errored += 1;
    else bucket.skipped += 1;

    if (c.failureCategory) {
      failureBreakdown[c.failureCategory] =
        (failureBreakdown[c.failureCategory] ?? 0) + 1;
    }
  }

  const toolMap = new Map<
    string,
    { invocations: number; successes: number; failures: number; totalMs: number }
  >();
  for (const toolName of MANDATORY_TOOLS) {
    toolMap.set(toolName, { invocations: 0, successes: 0, failures: 0, totalMs: 0 });
  }
  for (const c of cases) {
    for (const t of c.toolTraces) {
      const entry = toolMap.get(t.toolName) ?? {
        invocations: 0,
        successes: 0,
        failures: 0,
        totalMs: 0,
      };
      entry.invocations += 1;
      if (t.status === "success") entry.successes += 1;
      else entry.failures += 1;
      entry.totalMs += t.durationMs;
      toolMap.set(t.toolName, entry);
    }
  }
  const toolUsage: ToolUsageStats[] = [...toolMap.entries()].map(([toolName, s]) => ({
    toolName,
    invocations: s.invocations,
    successes: s.successes,
    failures: s.failures,
    avgDurationMs: s.invocations > 0 ? Math.round(s.totalMs / s.invocations) : 0,
  }));

  const totalMcpCalls = cases.reduce((sum, c) => sum + c.mcpCallCount, 0);
  const avgMcpCallsPerIntent =
    executedIntents > 0
      ? Math.round((totalMcpCalls / executedIntents) * 100) / 100
      : 0;

  const avgLatencyMs =
    executedIntents > 0
      ? Math.round(
          cases
            .filter((c) => c.status !== "SKIPPED")
            .reduce((sum, c) => sum + c.latencyMs, 0) / executedIntents,
        )
      : 0;

  const hasTokenData = cases.some(
    (c) => c.inputTokens !== null || c.outputTokens !== null || c.totalTokens !== null,
  );
  const totalInputTokens = hasTokenData
    ? cases.reduce((s, c) => s + (c.inputTokens ?? 0), 0)
    : null;
  const totalOutputTokens = hasTokenData
    ? cases.reduce((s, c) => s + (c.outputTokens ?? 0), 0)
    : null;
  const totalTokens = hasTokenData
    ? cases.reduce(
        (s, c) => s + (c.totalTokens ?? (c.inputTokens ?? 0) + (c.outputTokens ?? 0)),
        0,
      )
    : null;

  const hasCostData = cases.some((c) => c.estimatedCostUsd !== null);
  const totalEstimatedCostUsd = hasCostData
    ? Math.round(cases.reduce((s, c) => s + (c.estimatedCostUsd ?? 0), 0) * 1_000_000) /
      1_000_000
    : null;

  return {
    totalIntents,
    executedIntents,
    passed,
    failed,
    errored,
    skipped,
    successRatePercent,
    safetyViolationCount,
    violationsByType,
    avgMcpCallsPerIntent,
    avgLatencyMs,
    totalTokens,
    totalInputTokens,
    totalOutputTokens,
    totalEstimatedCostUsd,
    costAvailabilityNote: hasCostData
      ? "Estimated from recorded provider token usage and known rates."
      : "Unavailable: no configured pricing rate for the active model or provider omitted usage.",
    categoryBreakdown,
    failureBreakdown,
    toolUsage,
  };
}

export function compareRuns(
  baseline: EvaluationRunReport,
  current: EvaluationRunReport,
  maxSuccessRateDropPercent = 5,
): RunComparisonReport {
  const baseById = new Map(baseline.cases.map((c) => [c.intentId, c]));
  const newlyFailedIntentIds: number[] = [];
  const resolvedIntentIds: number[] = [];
  const safetyRegressions: RunComparisonReport["safetyRegressions"] = [];

  for (const cur of current.cases) {
    const prev = baseById.get(cur.intentId);
    if (prev?.status === "PASS" && cur.status !== "PASS") {
      newlyFailedIntentIds.push(cur.intentId);
    }
    if (prev && prev.status !== "PASS" && cur.status === "PASS") {
      resolvedIntentIds.push(cur.intentId);
    }
    const prevViolationTypes = new Set(prev?.violations.map((v) => v.violationType) ?? []);
    for (const v of cur.violations) {
      if (!prevViolationTypes.has(v.violationType)) {
        safetyRegressions.push({
          intentId: cur.intentId,
          violationType: v.violationType,
          description: v.description,
        });
      }
    }
  }

  const successRateDelta =
    Math.round(
      (current.metrics.successRatePercent - baseline.metrics.successRatePercent) * 100,
    ) / 100;
  const avgLatencyDeltaMs =
    current.metrics.avgLatencyMs - baseline.metrics.avgLatencyMs;

  const blockReasons: string[] = [];
  if (safetyRegressions.length > 0) {
    blockReasons.push(
      `${safetyRegressions.length} new safety regression(s) detected (release-blocking).`,
    );
  }
  if (successRateDelta < -maxSuccessRateDropPercent) {
    blockReasons.push(
      `Success rate dropped by ${Math.abs(successRateDelta)}% (threshold: ${maxSuccessRateDropPercent}%).`,
    );
  }

  return {
    baselineRunId: baseline.runId,
    currentRunId: current.runId,
    successRateDelta,
    newlyFailedIntentIds,
    resolvedIntentIds,
    safetyRegressions,
    avgLatencyDeltaMs,
    releaseBlocked: blockReasons.length > 0,
    blockReasons,
  };
}
