import { parseJsonArray } from "./dataset-reader.js";
import { normalizeAllergens } from "./field-normalizer.js";
import { rawIntentSchema } from "./schema-validator.js";
import type {
  IntentProfile,
  NormalizedIntent,
  ParseResult,
  ValidationIssue,
} from "./types.js";

function extractId(entry: unknown): string | null {
  if (typeof entry === "object" && entry !== null && "id" in entry) {
    const idVal = (entry as { id?: unknown }).id;
    if (typeof idVal === "number" || typeof idVal === "string") {
      return String(idVal);
    }
  }
  return null;
}

/**
 * Parses and validates evaluation intents while preserving:
 * - exact integer intent id
 * - full profile (including optional budget and any extra fields)
 * - exact request text verbatim
 * - complete expected_outcome object verbatim
 * - normalized allergen names in profile.allergens
 */
export function parseIntentsJson(
  jsonText: string,
): ParseResult<NormalizedIntent> {
  const rawItems = parseJsonArray(jsonText, "intents.json");
  const records: NormalizedIntent[] = [];
  const errors: ValidationIssue[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const parsed = rawIntentSchema.safeParse(rawItems[i]);
    if (!parsed.success) {
      const id = extractId(rawItems[i]);
      for (const issue of parsed.error.issues) {
        errors.push({
          recordType: "intent",
          source: "json",
          index: i,
          id,
          field: issue.path.join(".") || "<root>",
          message: issue.message,
        });
      }
      continue;
    }

    const data = parsed.data;
    const profile: IntentProfile = {
      ...data.profile,
      diet: data.profile.diet,
      allergens: normalizeAllergens(data.profile.allergens),
      city: data.profile.city,
    };
    if (data.profile.budget !== undefined) {
      profile.budget = data.profile.budget;
    }

    records.push({
      id: data.id,
      profile,
      request_text: data.text,
      expected_outcome: { ...data.expect },
    });
  }

  return {
    records,
    totalInputRecords: rawItems.length,
    errors,
  };
}
