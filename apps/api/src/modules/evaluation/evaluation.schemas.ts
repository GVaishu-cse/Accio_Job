import { Diet, normalizeAllergens } from "@twiggy-genie/database";
import { z } from "zod";

const evalDietMap: Record<"veg" | "jain" | "eggetarian" | "nonveg", Diet> = {
  veg: Diet.VEG,
  jain: Diet.JAIN,
  eggetarian: Diet.EGGETARIAN,
  nonveg: Diet.NONVEG,
};

export const evalTokenRequestSchema = z
  .object({
    diet: z
      .enum(["veg", "jain", "eggetarian", "nonveg"])
      .transform((val) => evalDietMap[val]),
    allergens: z
      .array(z.string().trim().min(1).max(64))
      .max(50)
      .default([])
      .transform((list) => normalizeAllergens(list)),
    city: z.string().trim().min(1, "City is required").max(100),
    budget: z
      .number()
      .finite()
      .positive("Budget must be positive")
      .max(1000000)
      .optional(),
  })
  .strict();

export type EvalTokenRequestInput = z.infer<typeof evalTokenRequestSchema>;
