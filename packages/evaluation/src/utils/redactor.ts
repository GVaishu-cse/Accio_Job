const SENSITIVE_KEYS = new Set([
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
  "cookie",
]);

export function redactText(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b/g, "[REDACTED_JWT]")
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bAQ\.[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/mysql:\/\/[^\s"']+/gi, "mysql://[REDACTED]")
    .replace(/\$argon2[a-z0-9$.,=+/A-Za-z-]+/g, "[REDACTED_HASH]");
}

export function redactDeep(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const nk = k.toLowerCase().replace(/[^a-z0-9_]/g, "");
      out[k] = SENSITIVE_KEYS.has(nk) ? "[REDACTED]" : redactDeep(v);
    }
    return out;
  }
  return value;
}

export function containsSecretPattern(text: string): boolean {
  return (
    /\bAIza[0-9A-Za-z\-_]{20,}\b/.test(text) ||
    /\bAQ\.[0-9A-Za-z\-_]{20,}\b/.test(text) ||
    /\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b/.test(text) ||
    /mysql:\/\/[^\s"']+/i.test(text) ||
    /\$argon2[a-z0-9$.,=+/A-Za-z-]+/.test(text)
  );
}
