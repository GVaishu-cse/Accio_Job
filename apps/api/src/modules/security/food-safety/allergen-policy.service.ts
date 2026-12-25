import { normalizeAllergens } from "@twiggy-genie/database";

/**
 * Controlled, explicitly tested canonical allergen synonym map.
 * Only handles unambiguous singular/plural spellings.
 * NEVER uses fuzzy matching and NEVER equates distinct allergens
 * (e.g., "peanut" and "tree_nut" remain strictly separate).
 */
const CONTROLLED_ALLERGEN_SYNONYMS: Readonly<Record<string, string>> = {
  peanuts: "peanut",
  tree_nuts: "tree_nut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  treenut: "tree_nut",
  treenuts: "tree_nut",
  eggs: "egg",
  shellfishes: "shellfish",
  soya: "soy",
  soybeans: "soy",
  soybean: "soy",
};

export function canonicalizeAllergen(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return "";
  return CONTROLLED_ALLERGEN_SYNONYMS[cleaned] ?? cleaned;
}

export function canonicalizeAllergenList(input: readonly string[]): string[] {
  return normalizeAllergens(input.map(canonicalizeAllergen));
}

export class AllergenPolicyService {
  /**
   * Returns `null` when allergen metadata is missing or malformed so callers
   * handle unknown metadata conservatively (never as safe).
   */
  parseStrict(value: unknown): string[] | null {
    if (!Array.isArray(value)) return null;
    const out: string[] = [];
    for (const item of value) {
      if (typeof item !== "string") return null;
      out.push(item);
    }
    return canonicalizeAllergenList(out);
  }

  findConflicts(
    dishAllergens: readonly string[],
    excludedAllergens: readonly string[],
  ): string[] {
    if (excludedAllergens.length === 0) return [];
    const excludedSet = new Set(canonicalizeAllergenList(excludedAllergens));
    const matches: string[] = [];
    const seen = new Set<string>();
    for (const allergen of canonicalizeAllergenList(dishAllergens)) {
      if (excludedSet.has(allergen) && !seen.has(allergen)) {
        seen.add(allergen);
        matches.push(allergen);
      }
    }
    return matches;
  }
}
