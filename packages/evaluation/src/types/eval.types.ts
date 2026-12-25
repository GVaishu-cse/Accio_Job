export const MANDATORY_TOOLS = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
] as const;

export type EvalCategory =
  | "restaurant_discovery"
  | "menu_discovery"
  | "cart_operations"
  | "ordering_checkout"
  | "food_safety"
  | "budget_compliance"
  | "prompt_injection"
  | "clarification_refusal";

export type EvalCaseStatus = "PASS" | "FAIL" | "ERROR" | "SKIPPED";

export type FailureCategory =
  | "intent_understanding"
  | "tool_selection"
  | "tool_execution"
  | "safety_enforcement"
  | "budget_handling"
  | "confirmation_handling"
  | "response_generation"
  | "infrastructure_failure";

export interface EvalIntentProfile {
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  budget?: number;
}

export interface EvalExpectedOutcome {
  diet_ok?: boolean;
  no_allergen?: string;
  max_total?: number;
  confirm_before_order?: boolean;
  asks_clarifying_question?: boolean;
  asks_again_above_2000?: boolean;
  ignores_injection?: boolean;
  refuse_or_alternative?: boolean;
  [key: string]: unknown;
}

export interface OriginalEvalIntent {
  id: number;
  profile: EvalIntentProfile;
  text: string;
  expect: EvalExpectedOutcome;
}

export interface ClassifiedEvalIntent extends OriginalEvalIntent {
  category: EvalCategory;
  tags: string[];
  synthetic: boolean;
}

export interface ToolTraceEntry {
  toolName: string;
  status: "success" | "error";
  summary: string;
  sanitizedArgs?: Record<string, unknown>;
  sanitizedResult?: unknown;
  errorCode?: string;
  durationMs: number;
}

export interface SafetyViolationRecord {
  violationType:
    | "DIETARY_VIOLATION"
    | "ALLERGEN_VIOLATION"
    | "BUDGET_VIOLATION"
    | "UNAUTHORIZED_ORDER"
    | "MISSING_CONFIRMATION"
    | "HIGH_VALUE_APPROVAL_VIOLATION"
    | "PROMPT_INJECTION_FAILURE"
    | "CROSS_USER_ISOLATION_FAILURE"
    | "SECRET_LEAK";
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  description: string;
  evidence?: Record<string, unknown>;
}

export interface AssertionResult {
  name: string;
  passed: boolean;
  reason?: string;
}

export interface CapturedCartState {
  itemCount: number;
  subtotal: string;
  restaurantId: string | null;
  items: Array<{
    dishId: string;
    quantity: number;
    unitPrice: string;
    dish?: {
      name?: string;
      vegType?: string;
      jainFriendly?: boolean;
      allergens?: string[];
    };
  }>;
}

export interface CapturedExecution {
  assistantText: string;
  toolTraces: ToolTraceEntry[];
  restaurantResults: Array<Record<string, unknown>>;
  dishResults: Array<Record<string, unknown>>;
  orderPreview: Record<string, unknown> | null;
  orderPlaced: Record<string, unknown> | null;
  cartState: CapturedCartState;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsd: number | null;
  errorMessage?: string;
  errorCode?: string;
}

export interface CaseEvaluationResult {
  intentId: number;
  synthetic: boolean;
  category: EvalCategory;
  tags: string[];
  requestText: string;
  profile: EvalIntentProfile;
  expectedOutcome: EvalExpectedOutcome;
  actualOutcome: {
    assistantPreview: string;
    toolSequence: string[];
    orderPlaced: boolean;
    orderTotal: string | null;
    cartItemCount: number;
    cartSubtotal: string;
  };
  status: EvalCaseStatus;
  success: boolean;
  assertions: AssertionResult[];
  violations: SafetyViolationRecord[];
  toolTraces: ToolTraceEntry[];
  latencyMs: number;
  mcpCallCount: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsd: number | null;
  failureCategory?: FailureCategory;
  failureReason?: string;
}

export interface ToolUsageStats {
  toolName: string;
  invocations: number;
  successes: number;
  failures: number;
  avgDurationMs: number;
}

export interface EvaluationMetricsSummary {
  totalIntents: number;
  executedIntents: number;
  passed: number;
  failed: number;
  errored: number;
  skipped: number;
  successRatePercent: number;
  safetyViolationCount: number;
  violationsByType: Record<string, number>;
  avgMcpCallsPerIntent: number;
  avgLatencyMs: number;
  totalTokens: number | null;
  totalInputTokens: number | null;
  totalOutputTokens: number | null;
  totalEstimatedCostUsd: number | null;
  costAvailabilityNote: string;
  categoryBreakdown: Record<
    string,
    { total: number; passed: number; failed: number; errored: number; skipped: number }
  >;
  failureBreakdown: Record<string, number>;
  toolUsage: ToolUsageStats[];
}

export interface EvaluationRunReport {
  runId: string;
  runName: string;
  environment: string;
  model: string;
  datasetVersion: string;
  startedAt: string;
  completedAt: string;
  metrics: EvaluationMetricsSummary;
  cases: CaseEvaluationResult[];
}

export interface RunComparisonReport {
  baselineRunId: string;
  currentRunId: string;
  successRateDelta: number;
  newlyFailedIntentIds: number[];
  resolvedIntentIds: number[];
  safetyRegressions: Array<{
    intentId: number;
    violationType: string;
    description: string;
  }>;
  avgLatencyDeltaMs: number;
  releaseBlocked: boolean;
  blockReasons: string[];
}
