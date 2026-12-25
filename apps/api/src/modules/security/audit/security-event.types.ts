export type SecurityEventType =
  | "PROMPT_INJECTION_DETECTED"
  | "UNAUTHORIZED_TOOL_CALL"
  | "DIET_RESTRICTION_BLOCKED"
  | "ALLERGEN_RESTRICTION_BLOCKED"
  | "MISSING_SAFETY_METADATA_BLOCKED"
  | "ORDER_CONFIRMATION_REJECTED"
  | "HIGH_VALUE_APPROVAL_REQUIRED"
  | "CROSS_USER_ACCESS_ATTEMPT"
  | "INVALID_MCP_AUTHENTICATION"
  | "TOOL_OUTPUT_FILTERED"
  | "TOOL_ARGUMENT_REJECTED";

export type SecuritySeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface SecurityEventRecord {
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  userId?: string | null;
  requestId?: string | null;
  timestamp: string;
  sourceComponent: string;
  reasonCode: string;
  metadata?: Record<string, unknown>;
}
