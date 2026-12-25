import { SensitiveDataFilter } from "./sensitive-data-filter.js";

export interface ResponseValidationResult {
  valid: boolean;
  data: unknown;
  truncatedOrRejected: boolean;
  reason?: string;
}

/**
 * Validates and filters tool outputs before returning them into Gemini context:
 * - Enforces maximum byte size (`maxOutputBytes`).
 * - Redacts secrets/keys/JWTs/DSNs/hashes (preserving the caller's own
 *   `confirmationId` on `preview_order` only).
 * - Rejects malformed non-serializable tool payloads safely.
 */
export class ResponseValidator {
  private readonly filter = new SensitiveDataFilter();

  validateToolOutput(params: {
    toolName: string;
    data: unknown;
    maxOutputBytes: number;
  }): ResponseValidationResult {
    let serialized: string;
    try {
      serialized = JSON.stringify(params.data ?? null);
    } catch {
      return {
        valid: false,
        truncatedOrRejected: true,
        reason: "MALFORMED_TOOL_RESPONSE",
        data: {
          error: {
            code: "MALFORMED_TOOL_RESPONSE",
            message: `Tool "${params.toolName}" returned an invalid response.`,
          },
        },
      };
    }

    const byteLength = Buffer.byteLength(serialized, "utf8");
    if (byteLength > params.maxOutputBytes) {
      return {
        valid: false,
        truncatedOrRejected: true,
        reason: "TOOL_OUTPUT_TOO_LARGE",
        data: {
          error: {
            code: "TOOL_OUTPUT_TOO_LARGE",
            message: `Tool "${params.toolName}" response exceeded the maximum allowed size (${params.maxOutputBytes} bytes). Narrow your search filters or reduce page size.`,
          },
        },
      };
    }

    // Allow current user's own confirmationId on preview_order ONLY.
    const preserveKeys =
      params.toolName === "preview_order"
        ? new Set(["confirmationId"])
        : undefined;

    const redacted = this.filter.redactDeep(params.data, preserveKeys);
    return {
      valid: true,
      truncatedOrRejected: false,
      data: redacted,
    };
  }
}
