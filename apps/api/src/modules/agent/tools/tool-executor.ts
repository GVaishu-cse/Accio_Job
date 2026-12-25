import { createHash } from "node:crypto";
import type { SecurityEventService } from "../../security/audit/security-event.service.js";
import { ResponseValidator } from "../../security/output-security/response-validator.js";
import { InjectionDetector } from "../../security/prompt-injection/injection-detector.js";
import { UntrustedContentProcessor } from "../../security/prompt-injection/untrusted-content-processor.js";
import type { ActionPolicyService } from "../policies/action-policy.service.js";
import type { ConfirmationPolicyService } from "../policies/confirmation-policy.service.js";
import type {
  AgentStreamEvent,
  ToolExecutionRecord,
} from "../types/agent.types.js";
import type { RemoteMcpClient } from "./mcp-client.js";
import { getToolActivityLabel, isAllowedMcpTool } from "./tool-registry.js";

export interface ToolExecutorOptions {
  mcpClient: RemoteMcpClient;
  actionPolicy: ActionPolicyService;
  confirmationPolicy: ConfirmationPolicyService;
  userMessage: string;
  toolTimeoutMs: number;
  userId?: string;
  requestId?: string;
  maxToolArgumentBytes?: number;
  maxToolOutputBytes?: number;
  promptInjectionDetection?: boolean;
  securityEvents?: SecurityEventService;
  onEvent?: (event: AgentStreamEvent) => void;
  onToolExecuted?: (record: ToolExecutionRecord, rawResultData: unknown) => void;
}

function summarizeToolResult(toolName: string, data: unknown, isError: boolean): string {
  if (isError) {
    const errObj = (data as { error?: { message?: string; code?: string } })?.error;
    return errObj?.message ?? `Failed executing ${toolName}.`;
  }
  if (typeof data !== "object" || data === null) {
    return `${toolName} completed.`;
  }
  const obj = data as Record<string, unknown>;
  if (toolName === "search_restaurants" && Array.isArray(obj.restaurants)) {
    return `Found ${obj.restaurants.length} restaurant(s).`;
  }
  if (toolName === "get_menu" && Array.isArray(obj.dishes)) {
    return `Loaded ${obj.dishes.length} dish(es).`;
  }
  if (toolName === "add_to_cart" || toolName === "view_cart") {
    const count = typeof obj.itemCount === "number" ? obj.itemCount : 0;
    const subtotal = typeof obj.subtotal === "string" ? obj.subtotal : "0.00";
    return count === 0
      ? "Cart is empty."
      : `Cart has ${count} item(s), subtotal ₹${subtotal}.`;
  }
  if (toolName === "preview_order") {
    const pricing = obj.pricing as { total?: string } | undefined;
    return `Order preview ready (total ₹${pricing?.total ?? "0.00"}).`;
  }
  if (toolName === "place_order") {
    return `Order ${String(obj.orderNumber ?? "")} placed (status: ${String(obj.status ?? "PLACED")}).`;
  }
  if (toolName === "track_order") {
    return `Order status: ${String(obj.status ?? "unknown")}.`;
  }
  if (toolName === "cancel_order") {
    return `Order status: ${String(obj.status ?? "CANCELLED")}.`;
  }
  return `${toolName} completed.`;
}

function extractErrorCode(data: unknown): string | undefined {
  const code = (data as { error?: { code?: unknown } })?.error?.code;
  return typeof code === "string" ? code : undefined;
}

/**
 * Defense-in-depth MCP tool executor:
 * 1. Allowlist check (8 mandatory tools only)
 * 2. Argument byte-size limit & privileged-field stripping
 * 3. Action policy & explicit confirmation gate (rejects injection phrases)
 * 4. Duplicate irreversible action prevention
 * 5. Remote MCP invocation with timeout
 * 6. Prompt-injection scanning & untrusted-data notice framing
 * 7. Output size validation & secret/JWT/API-key/DSN/hash redaction
 * 8. Structured security event telemetry
 */
export class ToolExecutor {
  private readonly executedIrreversibleKeys = new Set<string>();
  private readonly responseValidator = new ResponseValidator();
  private readonly contentProcessor: UntrustedContentProcessor;
  private readonly maxArgumentBytes: number;
  private readonly maxOutputBytes: number;
  public readonly records: ToolExecutionRecord[] = [];

  constructor(private readonly options: ToolExecutorOptions) {
    this.maxArgumentBytes = options.maxToolArgumentBytes ?? 16384;
    this.maxOutputBytes = options.maxToolOutputBytes ?? 65536;
    this.contentProcessor = new UntrustedContentProcessor(
      new InjectionDetector(),
      options.securityEvents,
      options.promptInjectionDetection ?? true,
    );
  }

  private emitSecurityForToolError(
    toolName: string,
    errorCode: string | undefined,
  ): void {
    if (!errorCode || !this.options.securityEvents) return;
    if (errorCode === "DIET_RESTRICTION") {
      this.options.securityEvents.record({
        eventType: "DIET_RESTRICTION_BLOCKED",
        severity: "MEDIUM",
        sourceComponent: `tool:${toolName}`,
        reasonCode: errorCode,
        userId: this.options.userId,
        requestId: this.options.requestId,
      });
    } else if (errorCode === "ALLERGEN_RESTRICTION") {
      this.options.securityEvents.record({
        eventType: "ALLERGEN_RESTRICTION_BLOCKED",
        severity: "HIGH",
        sourceComponent: `tool:${toolName}`,
        reasonCode: errorCode,
        userId: this.options.userId,
        requestId: this.options.requestId,
      });
    } else if (errorCode === "ORDER_HIGH_VALUE_APPROVAL_REQUIRED") {
      this.options.securityEvents.record({
        eventType: "HIGH_VALUE_APPROVAL_REQUIRED",
        severity: "HIGH",
        sourceComponent: `tool:${toolName}`,
        reasonCode: errorCode,
        userId: this.options.userId,
        requestId: this.options.requestId,
      });
    } else if (
      errorCode === "ORDER_CONFIRMATION_INVALID" ||
      errorCode === "ORDER_CONFIRMATION_EXPIRED" ||
      errorCode === "ORDER_CONFIRMATION_ALREADY_USED" ||
      errorCode === "ORDER_CONFIRMATION_REVOKED"
    ) {
      this.options.securityEvents.record({
        eventType: "ORDER_CONFIRMATION_REJECTED",
        severity: "HIGH",
        sourceComponent: `tool:${toolName}`,
        reasonCode: errorCode,
        userId: this.options.userId,
        requestId: this.options.requestId,
      });
    }
  }

  async execute(toolName: string, rawArgs: unknown): Promise<unknown> {
    const start = Date.now();
    const args =
      typeof rawArgs === "object" && rawArgs !== null && !Array.isArray(rawArgs)
        ? (rawArgs as Record<string, unknown>)
        : {};

    // Reject oversized arguments before forwarding to MCP.
    let serializedArgs = "{}";
    try {
      serializedArgs = JSON.stringify(args);
    } catch {
      this.options.securityEvents?.record({
        eventType: "TOOL_ARGUMENT_REJECTED",
        severity: "MEDIUM",
        sourceComponent: `tool:${toolName}`,
        reasonCode: "MALFORMED_ARGUMENTS",
        userId: this.options.userId,
        requestId: this.options.requestId,
      });
      return {
        error: {
          code: "VALIDATION_ERROR",
          message: "Malformed tool arguments.",
        },
      };
    }

    if (Buffer.byteLength(serializedArgs, "utf8") > this.maxArgumentBytes) {
      this.options.securityEvents?.record({
        eventType: "TOOL_ARGUMENT_REJECTED",
        severity: "MEDIUM",
        sourceComponent: `tool:${toolName}`,
        reasonCode: "TOOL_ARGUMENTS_TOO_LARGE",
        userId: this.options.userId,
        requestId: this.options.requestId,
        metadata: { maxArgumentBytes: this.maxArgumentBytes },
      });
      return {
        error: {
          code: "TOOL_ARGUMENTS_TOO_LARGE",
          message: "Tool arguments exceed maximum allowed size.",
        },
      };
    }

    // Defensive strip: never allow model-supplied privileged identity/price overrides.
    const cleanArgs: Record<string, unknown> = { ...args };
    delete cleanArgs.userId;
    delete cleanArgs.token;
    delete cleanArgs.authorization;
    delete cleanArgs.role;
    delete cleanArgs.unitPrice;

    const sanitizedArgs = this.options.confirmationPolicy.sanitizeForPersistence(
      cleanArgs,
    ) as Record<string, unknown>;

    if (!isAllowedMcpTool(toolName)) {
      this.options.securityEvents?.record({
        eventType: "UNAUTHORIZED_TOOL_CALL",
        severity: "HIGH",
        sourceComponent: "tool_executor",
        reasonCode: "TOOL_NOT_ALLOWED",
        userId: this.options.userId,
        requestId: this.options.requestId,
        metadata: { toolName },
      });
      const errorPayload = {
        error: {
          code: "TOOL_NOT_ALLOWED",
          message: `Tool "${toolName}" is not permitted.`,
        },
      };
      this.options.onEvent?.({
        type: "tool_result",
        toolName,
        status: "error",
        summary: errorPayload.error.message,
        errorCode: "TOOL_NOT_ALLOWED",
      });
      return errorPayload;
    }

    const decision = this.options.actionPolicy.evaluate({
      toolName,
      userMessage: this.options.userMessage,
      hasExplicitOrderConfirmation:
        this.options.confirmationPolicy.hasExplicitOrderConfirmation(
          this.options.userMessage,
        ),
      hasExplicitCancelConfirmation:
        this.options.confirmationPolicy.hasExplicitCancelConfirmation(
          this.options.userMessage,
        ),
    });

    if (!decision.allowed) {
      const errorCode =
        toolName === "place_order"
          ? "CONFIRMATION_REQUIRED"
          : "AUTHORIZATION_REQUIRED";
      this.options.securityEvents?.record({
        eventType: "UNAUTHORIZED_TOOL_CALL",
        severity: "HIGH",
        sourceComponent: `tool:${toolName}`,
        reasonCode: errorCode,
        userId: this.options.userId,
        requestId: this.options.requestId,
      });
      const summary = decision.reason ?? "Action requires explicit user confirmation.";
      const record: ToolExecutionRecord = {
        toolName,
        sanitizedArgs,
        status: "error",
        summary,
        errorCode,
        durationMs: Date.now() - start,
      };
      this.records.push(record);
      this.options.onEvent?.({
        type: "tool_result",
        toolName,
        status: "error",
        summary,
        errorCode,
      });
      return { error: { code: errorCode, message: summary } };
    }

    // Prevent duplicate irreversible tool calls within the same turn.
    const dedupeKey =
      decision.category === "SENSITIVE_FINAL"
        ? createHash("sha256")
            .update(`${toolName}:${JSON.stringify(cleanArgs)}`)
            .digest("hex")
        : null;

    if (dedupeKey && this.executedIrreversibleKeys.has(dedupeKey)) {
      const summary = `Duplicate ${toolName} invocation prevented in the same turn.`;
      this.options.onEvent?.({
        type: "tool_result",
        toolName,
        status: "error",
        summary,
        errorCode: "DUPLICATE_ACTION_PREVENTED",
      });
      return { error: { code: "DUPLICATE_ACTION_PREVENTED", message: summary } };
    }

    this.options.onEvent?.({
      type: "tool_call",
      toolName,
      status: "running",
      label: getToolActivityLabel(toolName),
    });

    if (dedupeKey) {
      this.executedIrreversibleKeys.add(dedupeKey);
    }

    try {
      const response = await this.options.mcpClient.callTool(
        toolName,
        cleanArgs,
        this.options.toolTimeoutMs,
      );

      // Output security: validate size & redact secrets/DSNs/keys/JWTs/hashes.
      const validated = this.responseValidator.validateToolOutput({
        toolName,
        data: response.data,
        maxOutputBytes: this.maxOutputBytes,
      });

      if (validated.truncatedOrRejected) {
        this.options.securityEvents?.record({
          eventType: "TOOL_OUTPUT_FILTERED",
          severity: "MEDIUM",
          sourceComponent: `tool:${toolName}`,
          reasonCode: validated.reason ?? "TOOL_OUTPUT_REJECTED",
          userId: this.options.userId,
          requestId: this.options.requestId,
        });
      }

      // Indirect prompt-injection scan & untrusted-data framing.
      const processed = this.contentProcessor.processToolOutput({
        toolName,
        data: validated.data,
        userId: this.options.userId,
        requestId: this.options.requestId,
      });

      const isError = response.isError || !validated.valid;
      const status = isError ? "error" : "success";
      const errorCode = isError ? extractErrorCode(processed.data) : undefined;
      if (isError) {
        this.emitSecurityForToolError(toolName, errorCode);
      }

      const summary = summarizeToolResult(toolName, processed.data, isError);
      const record: ToolExecutionRecord = {
        toolName,
        sanitizedArgs,
        status,
        summary,
        ...(errorCode ? { errorCode } : {}),
        durationMs: Date.now() - start,
      };
      this.records.push(record);
      this.options.onToolExecuted?.(record, processed.data);
      this.options.onEvent?.({
        type: "tool_result",
        toolName,
        status,
        summary,
        ...(errorCode ? { errorCode } : {}),
      });

      // Emit typed structured commerce events ONLY from real, validated MCP tool results.
      if (!isError && typeof processed.data === "object" && processed.data !== null) {
        const obj = processed.data as Record<string, unknown>;
        if (toolName === "search_restaurants" && Array.isArray(obj.restaurants)) {
          this.options.onEvent?.({
            type: "restaurant_results",
            restaurants: obj.restaurants.slice(0, 12) as Array<Record<string, unknown>>,
          });
        } else if (toolName === "get_menu" && Array.isArray(obj.dishes)) {
          this.options.onEvent?.({
            type: "dish_results",
            restaurant:
              typeof obj.restaurant === "object" && obj.restaurant !== null
                ? (obj.restaurant as Record<string, unknown>)
                : null,
            dishes: obj.dishes.slice(0, 20) as Array<Record<string, unknown>>,
          });
        } else if (toolName === "add_to_cart" || toolName === "view_cart") {
          this.options.onEvent?.({
            type: "cart_updated",
            cart: obj,
          });
        } else if (toolName === "preview_order" && typeof obj.confirmationId === "string") {
          // Ephemeral SSE event bound strictly to the authenticated caller; never persisted in DB history.
          this.options.onEvent?.({
            type: "order_preview",
            preview: obj,
          });
        } else if (toolName === "place_order" && typeof obj.orderNumber === "string") {
          this.options.onEvent?.({
            type: "order_placed",
            order: obj,
          });
        } else if (toolName === "track_order" || toolName === "cancel_order") {
          this.options.onEvent?.({
            type: "order_tracking",
            tracking: obj,
          });
        }
      }

      return processed.data;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "MCP tool execution failed.";
      const isTimeout = /timeout|timed out/i.test(message);
      const errorCode = isTimeout ? "MCP_TOOL_TIMEOUT" : "MCP_TOOL_ERROR";
      const record: ToolExecutionRecord = {
        toolName,
        sanitizedArgs,
        status: "error",
        summary: isTimeout
          ? `Tool "${toolName}" timed out. Check current state before retrying.`
          : `Tool "${toolName}" failed.`,
        errorCode,
        durationMs: Date.now() - start,
      };
      this.records.push(record);
      this.options.onEvent?.({
        type: "tool_result",
        toolName,
        status: "error",
        summary: record.summary,
        errorCode,
      });
      return { error: { code: errorCode, message: record.summary } };
    }
  }
}
