import { Diet, VegType } from "@twiggy-genie/database";
import {
  AllergenPolicyService,
  canonicalizeAllergenList,
} from "../security/food-safety/allergen-policy.service.js";
import type {
  SafetyEvaluationProfile,
  SafetyEvaluationResult,
  SafetyEvaluationSubject,
  SafetyViolation,
} from "./food-safety.types.js";

const allergenPolicy = new AllergenPolicyService();

export function normalizeAllergenValues(input: readonly string[]): string[] {
  return canonicalizeAllergenList(input);
}

/**
 * Safely parses an unknown allergen value.
 * Returns `null` when metadata is missing, non-array, or contains non-string entries
 * so callers can treat unknown allergen metadata conservatively (never as safe).
 */
export function parseStrictAllergenList(value: unknown): string[] | null {
  return allergenPolicy.parseStrict(value);
}

/**
 * Returns the exact VegType values allowed for a given Diet enum.
 */
export function getAllowedVegTypesForDiet(diet: Diet): VegType[] {
  switch (diet) {
    case Diet.VEG:
      return [VegType.veg];
    case Diet.JAIN:
      return [VegType.veg];
    case Diet.EGGETARIAN:
      return [VegType.veg, VegType.egg];
    case Diet.NONVEG:
      return [VegType.veg, VegType.egg, VegType.nonveg];
  }
}

/**
 * Deterministic dietary compatibility check.
 * Missing or unknown metadata ALWAYS evaluates to false (conservative safety posture).
 */
export function isDishDietCompatible(
  diet: Diet | string | null | undefined,
  vegType: VegType | string | null | undefined,
  jainFriendly: boolean | null | undefined,
): boolean {
  if (!diet || !VALID_DIETS.has(diet)) return false;
  if (!vegType || !VALID_VEG_TYPES.has(vegType)) return false;

  switch (diet) {
    case Diet.VEG:
      return vegType === VegType.veg;
    case Diet.JAIN:
      return vegType === VegType.veg && jainFriendly === true;
    case Diet.EGGETARIAN:
      return vegType === VegType.veg || vegType === VegType.egg;
    case Diet.NONVEG:
      return true;
    default:
      return false;
  }
}

const VALID_DIETS = new Set<string>([
  Diet.VEG,
  Diet.JAIN,
  Diet.EGGETARIAN,
  Diet.NONVEG,
]);

const VALID_VEG_TYPES = new Set<string>([
  VegType.veg,
  VegType.egg,
  VegType.nonveg,
]);

/**
 * Finds exact normalized allergen intersections between a dish and user exclusions.
 * Does NOT assume differently named allergens (e.g. peanut vs tree_nut) are equivalent.
 */
export function findAllergenConflicts(
  dishAllergens: readonly string[],
  excludedAllergens: readonly string[],
): string[] {
  return allergenPolicy.findConflicts(dishAllergens, excludedAllergens);
}

/**
 * Full deterministic dietary + allergen safety evaluation shared across
 * menu filtering, cart mutations, and future AI/MCP tools.
 */
export class FoodSafetyService {
  evaluateDishSafety(
    dish: SafetyEvaluationSubject,
    profile: SafetyEvaluationProfile,
  ): SafetyEvaluationResult {
    const violations: SafetyViolation[] = [];
    const dishAllergens = parseStrictAllergenList(dish.allergens);
    const userAllergens = parseStrictAllergenList(profile.allergens);

    const vegTypeKnown =
      typeof dish.vegType === "string" && VALID_VEG_TYPES.has(dish.vegType);
    const dietKnown =
      typeof profile.diet === "string" && VALID_DIETS.has(profile.diet);
    const jainKnown = typeof dish.jainFriendly === "boolean";

    const metadataComplete =
      vegTypeKnown &&
      dietKnown &&
      jainKnown &&
      dishAllergens !== null &&
      userAllergens !== null;

    if (!metadataComplete) {
      violations.push({
        code: "MISSING_SAFETY_METADATA",
        message:
          "Safety metadata for this dish or profile is missing or invalid; item cannot be verified as safe.",
        details: {
          dishId: dish.id,
          vegTypeKnown,
          jainKnown,
          dishAllergensKnown: dishAllergens !== null,
          userDietKnown: dietKnown,
          userAllergensKnown: userAllergens !== null,
        },
      });
    }

    const allowedByDiet =
      vegTypeKnown && dietKnown
        ? isDishDietCompatible(profile.diet, dish.vegType, dish.jainFriendly)
        : false;

    if (vegTypeKnown && dietKnown && !allowedByDiet) {
      violations.push({
        code: "DISH_DIET_RESTRICTION",
        message:
          profile.diet === Diet.JAIN
            ? "This dish is not Jain-friendly and does not match your dietary preferences."
            : "This dish does not match your dietary preferences.",
        details: {
          dishId: dish.id,
          dishName: dish.name,
          dishVegType: dish.vegType,
          dishJainFriendly: dish.jainFriendly,
          userDiet: profile.diet,
        },
      });
    }

    const conflictingAllergens =
      dishAllergens !== null && userAllergens !== null
        ? findAllergenConflicts(dishAllergens, userAllergens)
        : [];

    if (conflictingAllergens.length > 0) {
      violations.push({
        code: "DISH_ALLERGEN_RESTRICTION",
        message: `This dish contains excluded allergen(s): ${conflictingAllergens.join(", ")}.`,
        details: {
          dishId: dish.id,
          dishName: dish.name,
          conflictingAllergens,
        },
      });
    }

    return {
      safe: violations.length === 0,
      violations,
      conflictingAllergens,
      allowedByDiet,
      metadataComplete,
    };
  }
}
