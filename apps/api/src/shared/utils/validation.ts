import { z } from "zod";
import { BadRequestError } from "../errors/app-error.js";

/**
 * Validates input against a Zod schema and throws a structured 400 BadRequestError
 * on failure so API error responses stay uniform and safe.
 */
export function parseOrThrow<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown,
): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join(".") || "<root>",
      message: issue.message,
    }));
    throw new BadRequestError("Validation failed", details);
  }
  return result.data;
}

/**
 * Phone validation supporting Indian 10-digit mobile numbers (+91 optional)
 * as well as E.164 international phone numbers (+[country][number]).
 */
export const phoneNumberSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s\-()]/g, ""))
  .refine((val) => /^(\+?[1-9]\d{7,14}|[6-9]\d{9})$/.test(val), {
    message:
      "Phone number must be a valid 10-digit Indian mobile number or E.164 international number",
  });

/**
 * Postal code validation: strict 6-digit format for India, flexible alphanumeric
 * format (3-12 chars) for international addresses.
 */
export function isValidPostalCode(postalCode: string, country: string): boolean {
  const trimmed = postalCode.trim();
  const normalizedCountry = country.trim().toLowerCase();
  if (normalizedCountry === "india" || normalizedCountry === "in") {
    return /^[1-9]\d{5}$/.test(trimmed);
  }
  return /^[A-Za-z0-9][A-Za-z0-9\s-]{1,11}$/.test(trimmed);
}

/**
 * Parses duration strings such as "15m", "7d", "3600s", "12h" into milliseconds.
 */
export function parseDurationToMs(duration: string): number {
  const match = /^(\d+)(ms|s|m|h|d)$/.exec(duration.trim());
  if (!match) {
    throw new Error(`Unsupported duration format: "${duration}"`);
  }
  const amount = Number(match[1]);
  const unit = match[2];
  switch (unit) {
    case "ms":
      return amount;
    case "s":
      return amount * 1000;
    case "m":
      return amount * 60 * 1000;
    case "h":
      return amount * 60 * 60 * 1000;
    case "d":
      return amount * 24 * 60 * 60 * 1000;
    default:
      throw new Error(`Unsupported duration unit: "${unit}"`);
  }
}

export function decimalToNumber(
  value: { toNumber(): number } | number | string | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return value.toNumber();
}

export function toAllergenArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}
