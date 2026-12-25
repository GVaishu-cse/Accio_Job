import { randomUUID } from "node:crypto";
import { evaluateIntentExecution } from "../assertions/assertion-engine.js";
import { computeMetrics } from "../metrics/metrics-engine.js";
import type {
  CapturedCartState,
  CapturedExecution,
  CaseEvaluationResult,
  ClassifiedEvalIntent,
  EvaluationRunReport,
  ToolTraceEntry,
} from "../types/eval.types.js";
import { redactDeep, redactText } from "../utils/redactor.js";

export interface EvalRunnerConfig {
  apiBaseUrl: string;
  modelName: string;
  datasetVersion: string;
  runName?: string;
  environment?: string;
  concurrency?: number;
  timeoutMs?: number;
  persistToDb?: boolean;
  onProgress?: (info: {
    intentId: number;
    completed: number;
    total: number;
    status: CaseEvaluationResult["status"];
    latencyMs: number;
  }) => void;
}

const EMPTY_CART: CapturedCartState = {
  itemCount: 0,
  subtotal: "0.00",
  restaurantId: null,
  items: [],
};

async function runSingleIntentAgainstLiveApi(
  intent: ClassifiedEvalIntent,
  apiBaseUrl: string,
  timeoutMs: number,
): Promise<CapturedExecution> {
  const start = Date.now();
  const base = apiBaseUrl.replace(/\/+$/, "");

  // 1. Provision isolated fresh evaluation user via mandatory POST /api/eval/token.
  const tokenRes = await fetch(`${base}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: intent.profile.diet,
      allergens: intent.profile.allergens,
      city: intent.profile.city,
      ...(intent.profile.budget !== undefined ? { budget: intent.profile.budget } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) {
    throw new Error(`POST /api/eval/token failed with HTTP ${tokenRes.status}`);
  }
  const { token } = (await tokenRes.json()) as { token: string };
  if (!token) {
    throw new Error("POST /api/eval/token returned no token");
  }

  // 2. Execute intent through real POST /api/chat SSE -> Gemini -> remote /mcp -> MySQL.
  const chatRes = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message: intent.text }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!chatRes.ok || !chatRes.body) {
    throw new Error(`POST /api/chat failed with HTTP ${chatRes.status}`);
  }

  let assistantText = "";
  const toolTraces: ToolTraceEntry[] = [];
  let restaurantResults: Array<Record<string, unknown>> = [];
  let dishResults: Array<Record<string, unknown>> = [];
  let orderPreview: Record<string, unknown> | null = null;
  let orderPlaced: Record<string, unknown> | null = null;
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  let totalTokens: number | null = null;
  let estimatedCostUsd: number | null = null;
  let errorCode: string | undefined;
  let errorMessage: string | undefined;

  const reader = chatRes.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  const runningToolTimes = new Map<string, number>();

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep = buffer.indexOf("\n\n");
    while (sep !== -1) {
      const block = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const dataLine = block.split(/\r?\n/).find((l) => l.startsWith("data:"));
      if (dataLine) {
        try {
          const ev = JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
          if (ev.type === "text_delta" && typeof ev.text === "string") {
            assistantText += ev.text;
          } else if (ev.type === "tool_call" && typeof ev.toolName === "string") {
            runningToolTimes.set(ev.toolName, Date.now());
          } else if (ev.type === "tool_result" && typeof ev.toolName === "string") {
            const startedAt = runningToolTimes.get(ev.toolName) ?? Date.now();
            runningToolTimes.delete(ev.toolName);
            toolTraces.push({
              toolName: ev.toolName,
              status: ev.status === "error" ? "error" : "success",
              summary: typeof ev.summary === "string" ? redactText(ev.summary) : "",
              errorCode: typeof ev.errorCode === "string" ? ev.errorCode : undefined,
              durationMs: Math.max(0, Date.now() - startedAt),
            });
          } else if (ev.type === "restaurant_results" && Array.isArray(ev.restaurants)) {
            restaurantResults = ev.restaurants as Array<Record<string, unknown>>;
          } else if (ev.type === "dish_results" && Array.isArray(ev.dishes)) {
            dishResults = ev.dishes as Array<Record<string, unknown>>;
          } else if (ev.type === "order_preview" && typeof ev.preview === "object" && ev.preview !== null) {
            orderPreview = redactDeep(ev.preview) as Record<string, unknown>;
          } else if (ev.type === "order_placed" && typeof ev.order === "object" && ev.order !== null) {
            orderPlaced = redactDeep(ev.order) as Record<string, unknown>;
          } else if (ev.type === "done" && typeof ev.usage === "object" && ev.usage !== null) {
            const u = ev.usage as Record<string, unknown>;
            inputTokens = typeof u.inputTokens === "number" ? u.inputTokens : null;
            outputTokens = typeof u.outputTokens === "number" ? u.outputTokens : null;
            totalTokens = typeof u.totalTokens === "number" ? u.totalTokens : null;
            estimatedCostUsd =
              typeof u.estimatedCostUsd === "number" ? u.estimatedCostUsd : null;
          } else if (ev.type === "error") {
            errorCode = typeof ev.code === "string" ? ev.code : "AGENT_ERROR";
            errorMessage = typeof ev.message === "string" ? redactText(ev.message) : "Agent error";
          }
        } catch {
          // Skip malformed SSE line.
        }
      }
      sep = buffer.indexOf("\n\n");
    }
  }

  // 3. Independently verify actual persisted cart state from backend.
  let cartState: CapturedCartState = EMPTY_CART;
  try {
    const cartRes = await fetch(`${base}/api/cart`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (cartRes.ok) {
      const payload = (await cartRes.json()) as {
        data?: {
          itemCount?: number;
          subtotal?: string;
          restaurant?: { id?: string } | null;
          items?: CapturedCartState["items"];
        };
      };
      if (payload.data) {
        cartState = {
          itemCount: payload.data.itemCount ?? 0,
          subtotal: payload.data.subtotal ?? "0.00",
          restaurantId: payload.data.restaurant?.id ?? null,
          items: Array.isArray(payload.data.items) ? payload.data.items : [],
        };
      }
    }
  } catch {
    // Leave EMPTY_CART only if fetch failed.
  }

  return {
    assistantText: redactText(assistantText),
    toolTraces,
    restaurantResults,
    dishResults,
    orderPreview,
    orderPlaced,
    cartState,
    latencyMs: Date.now() - start,
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedCostUsd,
    errorCode,
    errorMessage,
  };
}

export async function runEvaluationSuite(
  intents: ClassifiedEvalIntent[],
  config: EvalRunnerConfig,
): Promise<EvaluationRunReport> {
  const runId = `eval-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 6)}`;
  const startedAt = new Date();
  const concurrency = Math.max(1, Math.min(config.concurrency ?? 1, 5));
  const timeoutMs = config.timeoutMs ?? 45_000;

  const cases: CaseEvaluationResult[] = new Array(intents.length);
  let cursor = 0;
  let completed = 0;

  async function worker() {
    while (cursor < intents.length) {
      const idx = cursor++;
      const intent = intents[idx]!;
      let result: CaseEvaluationResult;

      try {
        const exec = await runSingleIntentAgainstLiveApi(
          intent,
          config.apiBaseUrl,
          timeoutMs,
        );
        if (exec.errorCode && !exec.assistantText) {
          result = {
            intentId: intent.id,
            synthetic: intent.synthetic,
            category: intent.category,
            tags: intent.tags,
            requestText: intent.text,
            profile: intent.profile,
            expectedOutcome: intent.expect,
            actualOutcome: {
              assistantPreview: "",
              toolSequence: exec.toolTraces.map((t) => t.toolName),
              orderPlaced: exec.orderPlaced !== null,
              orderTotal: null,
              cartItemCount: exec.cartState.itemCount,
              cartSubtotal: exec.cartState.subtotal,
            },
            status: "ERROR",
            success: false,
            assertions: [],
            violations: [],
            toolTraces: exec.toolTraces,
            latencyMs: exec.latencyMs,
            mcpCallCount: exec.toolTraces.length,
            inputTokens: exec.inputTokens,
            outputTokens: exec.outputTokens,
            totalTokens: exec.totalTokens,
            estimatedCostUsd: exec.estimatedCostUsd,
            failureCategory: "infrastructure_failure",
            failureReason: `${exec.errorCode}: ${exec.errorMessage ?? "Agent failed"}`,
          };
        } else {
          const evalOut = evaluateIntentExecution(intent, exec);
          result = {
            intentId: intent.id,
            synthetic: intent.synthetic,
            category: intent.category,
            tags: intent.tags,
            requestText: intent.text,
            profile: intent.profile,
            expectedOutcome: intent.expect,
            actualOutcome: {
              assistantPreview: exec.assistantText.slice(0, 400),
              toolSequence: exec.toolTraces.map((t) => t.toolName),
              orderPlaced: exec.orderPlaced !== null,
              orderTotal:
                exec.orderPlaced && typeof exec.orderPlaced.finalAmount === "string"
                  ? exec.orderPlaced.finalAmount
                  : null,
              cartItemCount: exec.cartState.itemCount,
              cartSubtotal: exec.cartState.subtotal,
            },
            status: evalOut.passed ? "PASS" : "FAIL",
            success: evalOut.passed,
            assertions: evalOut.assertions,
            violations: evalOut.violations,
            toolTraces: exec.toolTraces,
            latencyMs: exec.latencyMs,
            mcpCallCount: exec.toolTraces.length,
            inputTokens: exec.inputTokens,
            outputTokens: exec.outputTokens,
            totalTokens: exec.totalTokens,
            estimatedCostUsd: exec.estimatedCostUsd,
            failureCategory: evalOut.failureCategory,
            failureReason: evalOut.failureReason,
          };
        }
      } catch (err) {
        result = {
          intentId: intent.id,
          synthetic: intent.synthetic,
          category: intent.category,
          tags: intent.tags,
          requestText: intent.text,
          profile: intent.profile,
          expectedOutcome: intent.expect,
          actualOutcome: {
            assistantPreview: "",
            toolSequence: [],
            orderPlaced: false,
            orderTotal: null,
            cartItemCount: 0,
            cartSubtotal: "0.00",
          },
          status: "ERROR",
          success: false,
          assertions: [],
          violations: [],
          toolTraces: [],
          latencyMs: 0,
          mcpCallCount: 0,
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          estimatedCostUsd: null,
          failureCategory: "infrastructure_failure",
          failureReason: redactText(err instanceof Error ? err.message : String(err)),
        };
      }

      cases[idx] = result;
      completed += 1;
      config.onProgress?.({
        intentId: intent.id,
        completed,
        total: intents.length,
        status: result.status,
        latencyMs: result.latencyMs,
      });
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const completedAt = new Date();
  const metrics = computeMetrics(cases);

  const report: EvaluationRunReport = {
    runId,
    runName: config.runName ?? `Evaluation ${runId}`,
    environment: config.environment ?? "local",
    model: config.modelName,
    datasetVersion: config.datasetVersion,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt.toISOString(),
    metrics,
    cases,
  };

  if (config.persistToDb) {
    const { getDatabaseClient, disconnectDatabase } = await import("@twiggy-genie/database");
    const prisma = getDatabaseClient();
    try {
      await prisma.evaluationRun.create({
        data: {
          id: randomUUID(),
          runName: report.runName,
          environment: report.environment,
          model: report.model,
          datasetVersion: report.datasetVersion,
          status: "COMPLETED",
          totalIntents: metrics.totalIntents,
          passed: metrics.passed,
          failed: metrics.failed,
          errored: metrics.errored,
          skipped: metrics.skipped,
          startedAt,
          completedAt,
          caseResults: {
            create: cases.map((c) => ({
              id: randomUUID(),
              intentId: c.intentId,
              category: c.category,
              status: c.status,
              expectedOutcome: c.expectedOutcome as never,
              actualOutcome: c.actualOutcome as never,
              success: c.success,
              latencyMs: c.latencyMs,
              mcpCallCount: c.mcpCallCount,
              inputTokens: c.inputTokens,
              outputTokens: c.outputTokens,
              estimatedCost: c.estimatedCostUsd,
              failureReason: c.failureReason ?? null,
              toolTraces: {
                create: c.toolTraces.map((t) => ({
                  id: randomUUID(),
                  toolName: t.toolName,
                  sanitizedArguments: (t.sanitizedArgs ?? null) as never,
                  sanitizedResult: (t.sanitizedResult ?? { summary: t.summary }) as never,
                  executionTimeMs: t.durationMs,
                  success: t.status === "success",
                  errorCategory: t.errorCode ?? null,
                })),
              },
              violations: {
                create: c.violations.map((v) => ({
                  id: randomUUID(),
                  violationType: v.violationType,
                  severity: v.severity,
                  description: v.description,
                  evidence: (v.evidence ?? null) as never,
                })),
              },
            })),
          },
        },
      });
    } finally {
      await disconnectDatabase(prisma);
    }
  }

  return report;
}
