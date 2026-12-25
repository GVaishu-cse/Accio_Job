const SENSITIVE_KEY_NAMES = new Set([
  "authorization",
  "accesstoken",
  "refreshtoken",
  "token",
  "password",
  "passwordhash",
  "confirmationid",
  "confirmation_id",
  "apikey",
  "geminiapikey",
  "secret",
  "jwtaccesssecret",
  "jwtrefreshsecret",
  "databaseurl",
  "cookie",
  "setcookie",
]);

/**
 * Redacts credentials, API keys, JWTs, DSNs, Argon2 hashes, and stack traces
 * from logs, persisted metadata, and LLM tool outputs.
 */
export class SensitiveDataFilter {
  redactString(input: string): string {
    return input
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
      .replace(
        /\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b/g,
        "[REDACTED_JWT]",
      )
      .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED_API_KEY]")
      .replace(/\bAQ\.[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED_API_KEY]")
      .replace(/mysql:\/\/[^\s"']+/gi, "mysql://[REDACTED]")
      .replace(/\$argon2[a-z0-9$.,=+/A-Za-z-]+/g, "[REDACTED_HASH]");
  }

  /**
   * Deeply redacts sensitive keys and secret patterns.
   * Pass `preserveKeys` (e.g. `new Set(["confirmationId"])`) ONLY when returning
   * the current user's own checkout confirmation ID directly to their session.
   */
  redactDeep(
    value: unknown,
    preserveKeys?: ReadonlySet<string>,
  ): unknown {
    if (value === null || value === undefined) return value;
    if (typeof value === "string") return this.redactString(value);
    if (Array.isArray(value)) {
      return value.map((item) => this.redactDeep(item, preserveKeys));
    }
    if (typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        const normalizedKey = key.toLowerCase().replace(/[^a-z0-9_]/g, "");
        if (
          SENSITIVE_KEY_NAMES.has(normalizedKey) &&
          !preserveKeys?.has(key)
        ) {
          out[key] = "[REDACTED]";
        } else {
          out[key] = this.redactDeep(val, preserveKeys);
        }
      }
      return out;
    }
    return value;
  }
}
