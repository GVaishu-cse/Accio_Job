import type { Diet, VegType } from "@twiggy-genie/database";

export interface SafetyEvaluationSubject {
  id: string;
  name: string;
  vegType: VegType | string | null | undefined;
  jainFriendly: boolean | null | undefined;
  allergens: unknown;
}

export interface SafetyEvaluationProfile {
  diet: Diet | string | null | undefined;
  allergens: unknown;
}

export type SafetyViolationCode =
  | "MISSING_SAFETY_METADATA"
  | "DISH_DIET_RESTRICTION"
  | "DISH_ALLERGEN_RESTRICTION";

export interface SafetyViolation {
  code: SafetyViolationCode;
  message: string;
  details?: Record<string, unknown>;
}

export interface SafetyEvaluationResult {
  safe: boolean;
  violations: SafetyViolation[];
  conflictingAllergens: string[];
  allowedByDiet: boolean;
  metadataComplete: boolean;
}
