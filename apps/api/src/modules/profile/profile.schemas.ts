import { Diet, normalizeAllergens } from "@twiggy-genie/database";
import { z } from "zod";

export const dietInputSchema = z.enum([
  Diet.VEG,
  Diet.JAIN,
  Diet.EGGETARIAN,
  Diet.NONVEG,
]);

export const updateProfileSchema = z
  .object({
    diet: dietInputSchema.optional(),
    allergens: z
      .array(z.string().trim().min(1).max(64))
      .max(50)
      .transform((list) => normalizeAllergens(list))
      .optional(),
    preferredCity: z.string().trim().min(1).max(100).nullable().optional(),
    budget: z
      .number()
      .finite()
      .positive("Budget must be a positive monetary amount")
      .max(1000000)
      .nullable()
      .optional(),
    spicePreference: z
      .number()
      .int()
      .min(0)
      .max(5)
      .nullable()
      .optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one profile field must be provided",
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
