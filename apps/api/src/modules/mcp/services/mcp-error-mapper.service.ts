import { ZodError } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";

export interface MappedMcpError {
  code: string;
  message: string;
  details?: unknown;
}

const APP_CODE_MAP: Record<string, string> = {
  UNAUTHORIZED: "AUTHENTICATION_REQUIRED",
  TOKEN_INVALID: "INVALID_ACCESS_TOKEN",
  TOKEN_EXPIRED: "INVALID_ACCESS_TOKEN",
  RESTAURANT_CLOSED: "RESTAURANT_CLOSED",
  ORDER_RESTAURANT_CLOSED: "RESTAURANT_CLOSED",
  DISH_DIET_RESTRICTION: "DIET_RESTRICTION",
  ORDER_DIET_RESTRICTION: "DIET_RESTRICTION",
  DISH_ALLERGEN_RESTRICTION: "ALLERGEN_RESTRICTION",
  ORDER_ALLERGEN_RESTRICTION: "ALLERGEN_RESTRICTION",
  ORDER_CART_EMPTY: "CART_EMPTY",
  CART_RESTAURANT_CONFLICT: "CART_RESTAURANT_CONFLICT",
  ORDER_CONFIRMATION_INVALID: "ORDER_CONFIRMATION_INVALID",
  ORDER_CONFIRMATION_EXPIRED: "ORDER_CONFIRMATION_EXPIRED",
  ORDER_CONFIRMATION_ALREADY_USED: "ORDER_CONFIRMATION_ALREADY_USED",
  ORDER_CONFIRMATION_REVOKED: "ORDER_CONFIRMATION_REVOKED",
  ORDER_HIGH_VALUE_APPROVAL_REQUIRED: "ORDER_HIGH_VALUE_APPROVAL_REQUIRED",
  ORDER_CANNOT_CANCEL: "ORDER_CANNOT_CANCEL",
  ORDER_INVALID_STATUS_TRANSITION: "ORDER_CANNOT_CANCEL",
  BAD_REQUEST: "VALIDATION_ERROR",
};

/**
 * Converts application, Zod, and unexpected errors into safe, structured MCP error
 * payloads without ever exposing stack traces, SQL details, or secrets.
 */
export function mapToMcpError(err: unknown): MappedMcpError {
  if (err instanceof ZodError) {
    return {
      code: "VALIDATION_ERROR",
      message: "Invalid tool arguments.",
      details: err.issues.map((issue) => ({
        field: issue.path.join(".") || "<root>",
        message: issue.message,
      })),
    };
  }

  if (err instanceof AppError) {
    let code = APP_CODE_MAP[err.code] ?? err.code;
    if (err.code === "NOT_FOUND") {
      if (/restaurant/i.test(err.message)) code = "RESTAURANT_NOT_FOUND";
      else if (/dish/i.test(err.message)) code = "DISH_NOT_FOUND";
      else if (/order/i.test(err.message)) code = "ORDER_NOT_FOUND";
    }
    return {
      code,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    };
  }

  return {
    code: "INTERNAL_ERROR",
    message: "An unexpected internal error occurred while executing the tool.",
  };
}

export function buildMcpSuccessResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload),
      },
    ],
  };
}

export function buildMcpErrorResult(mapped: MappedMcpError) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ error: mapped }),
      },
    ],
  };
}
