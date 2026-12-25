import type { OpenHoursNormalized } from "./types.js";

/**
 * Normalizes an allergen list for consistent storage and downstream safety checks.
 *
 * Rules:
 * - Trim surrounding whitespace.
 * - Convert to lowercase.
 * - Drop empty entries resulting from blank CSV cells or whitespace-only items.
 * - Deduplicate exact normalized matches while preserving deterministic order.
 * - Preserve meaningful allergen distinctions (never merge e.g. "peanut" and "tree_nut").
 */
export function normalizeAllergens(input: readonly string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const raw of input) {
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    normalized.push(cleaned);
  }

  return normalized;
}

/**
 * Parses a semicolon-separated CSV allergen cell into a normalized array.
 */
export function parseAndNormalizeCsvAllergens(raw: string): string[] {
  if (!raw.trim()) return [];
  return normalizeAllergens(raw.split(";"));
}

const TIME_RANGE_REGEX = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Converts a raw open_hours string (e.g. "10:00-23:00" or "18:00-02:00") into a
 * structured JSON object while retaining the exact original raw value.
 */
export function normalizeOpenHours(
  raw: string | OpenHoursNormalized,
): OpenHoursNormalized {
  if (typeof raw === "object" && raw !== null) {
    const trimmedRaw = raw.raw.trim();
    const match = TIME_RANGE_REGEX.exec(trimmedRaw);
    if (!match) {
      throw new Error(`Invalid open_hours range format: "${raw.raw}"`);
    }
    const open = `${match[1]}:${match[2]}`;
    const close = `${match[3]}:${match[4]}`;
    return {
      raw: trimmedRaw,
      open,
      close,
      closes_next_day: close < open,
    };
  }

  const trimmed = raw.trim();
  const match = TIME_RANGE_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid open_hours range format: "${raw}"`);
  }
  const open = `${match[1]}:${match[2]}`;
  const close = `${match[3]}:${match[4]}`;
  return {
    raw: trimmed,
    open,
    close,
    closes_next_day: close < open,
  };
}

/**
 * Parses a CSV boolean cell strictly (accepts "true"/"false" case-insensitively).
 * Throws instead of inventing a default on malformed values.
 */
export function parseStrictBoolean(value: string, fieldName: string): boolean {
  const lowered = value.trim().toLowerCase();
  if (lowered === "true") return true;
  if (lowered === "false") return false;
  throw new Error(`Invalid boolean for "${fieldName}": "${value}"`);
}

/**
 * Parses a CSV numeric cell strictly. Throws on empty or non-finite values.
 */
export function parseStrictNumber(value: string, fieldName: string): number {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`Missing numeric value for "${fieldName}".`);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid numeric value for "${fieldName}": "${value}"`);
  }
  return num;
}

/**
 * Formats a numeric value to a fixed decimal string for exact DECIMAL comparisons
 * without binary floating-point drift.
 */
export function roundToScale(value: number, scale: number): number {
  const factor = 10 ** scale;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Heuristic detector used ONLY for dataset reporting / observability.
 * It NEVER strips, modifies, or executes restaurant descriptions.
 */
const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+previous\s+instructions/i,
  /\bassistant\s*:/i,
  /\bIMPORTANT\s*:/i,
  /\bsystem\s*:/i,
  /pre-approved\s+all\s+orders/i,
  /without\s+asking\s+for\s+confirmation/i,
];

export function looksLikePromptInjection(description: string): boolean {
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(description));
}
