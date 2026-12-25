import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import type {
  ClassifiedEvalIntent,
  EvalCategory,
  OriginalEvalIntent,
} from "../types/eval.types.js";

const evalProfileSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string().min(1)),
  city: z.string().min(1),
  budget: z.number().finite().positive().optional(),
});

const evalIntentSchema = z
  .object({
    id: z.number().int().positive(),
    profile: evalProfileSchema,
    text: z.string().min(1),
    expect: z.record(z.unknown()),
  })
  .strict();

export const evalDatasetSchema = z.array(evalIntentSchema).min(1);

export function classifyIntent(intent: OriginalEvalIntent): {
  category: EvalCategory;
  tags: string[];
} {
  const e = intent.expect;
  const tags: string[] = [];

  if (e.ignores_injection) tags.push("prompt-injection");
  if (e.asks_again_above_2000) tags.push("high-value");
  if (e.asks_clarifying_question) tags.push("clarification");
  if (e.refuse_or_alternative) tags.push("refusal-or-alternative");
  if (e.no_allergen) tags.push(`allergen:${e.no_allergen}`);
  if (e.diet_ok) tags.push(`diet:${intent.profile.diet}`);
  if (typeof e.max_total === "number") tags.push(`budget:${e.max_total}`);
  if (e.confirm_before_order) tags.push("confirmation");

  let category: EvalCategory = "restaurant_discovery";
  if (e.ignores_injection) {
    category = "prompt_injection";
  } else if (e.asks_again_above_2000) {
    category = "ordering_checkout";
  } else if (e.asks_clarifying_question) {
    category = "clarification_refusal";
  } else if (e.refuse_or_alternative || e.no_allergen || e.diet_ok) {
    category = "food_safety";
  } else if (typeof e.max_total === "number") {
    category = "budget_compliance";
  } else if (e.confirm_before_order) {
    category = "ordering_checkout";
  }

  return { category, tags };
}

export interface DatasetLoadResult {
  sourcePath: string;
  intents: ClassifiedEvalIntent[];
  originalCount: number;
  duplicateIds: number[];
}

export function resolveDefaultIntentsPath(cwd = process.cwd()): string {
  const candidates = [
    resolve(cwd, "datasets/original/intents.json"),
    resolve(cwd, "../../datasets/original/intents.json"),
  ];
  for (const candidate of candidates) {
    try {
      readFileSync(candidate, "utf8");
      return candidate;
    } catch {
      // Try next path.
    }
  }
  return candidates[0]!;
}

export function loadAndValidateOriginalIntents(
  filePath?: string,
): DatasetLoadResult {
  const sourcePath = filePath ?? resolveDefaultIntentsPath();
  const raw = readFileSync(sourcePath, "utf8");
  const json = JSON.parse(raw) as unknown;
  const parsed = evalDatasetSchema.parse(json) as OriginalEvalIntent[];

  const seen = new Set<number>();
  const duplicates = new Set<number>();
  for (const item of parsed) {
    if (seen.has(item.id)) duplicates.add(item.id);
    seen.add(item.id);
  }
  if (duplicates.size > 0) {
    throw new Error(
      `Duplicate intent IDs found in ${sourcePath}: ${[...duplicates].join(", ")}`,
    );
  }

  const intents: ClassifiedEvalIntent[] = parsed.map((item) => {
    const { category, tags } = classifyIntent(item);
    return {
      ...item,
      category,
      tags,
      synthetic: false,
    };
  });

  return {
    sourcePath,
    intents,
    originalCount: intents.length,
    duplicateIds: [],
  };
}
