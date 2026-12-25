import { VegType, normalizeAllergens } from "@twiggy-genie/database";
import { z } from "zod";

export const getMenuInputShape = {
  restaurantId: z
    .string()
    .trim()
    .min(1)
    .max(10)
    .describe("Exact restaurant ID (e.g., R001)."),
  vegType: z
    .enum([VegType.veg, VegType.egg, VegType.nonveg])
    .optional()
    .describe("Optional dish veg type filter: veg, egg, or nonveg."),
  jainFriendly: z
    .boolean()
    .optional()
    .describe("If true, return only Jain-friendly dishes."),
  maxPrice: z
    .number()
    .finite()
    .nonnegative()
    .optional()
    .describe("Maximum dish price in INR."),
  minPrice: z
    .number()
    .finite()
    .nonnegative()
    .optional()
    .describe("Minimum dish price in INR."),
  spiceLevel: z
    .number()
    .int()
    .min(0)
    .max(5)
    .optional()
    .describe("Exact spice level filter (0 to 5)."),
  allergens: z
    .array(z.string().trim().min(1).max(64))
    .max(50)
    .optional()
    .describe(
      "List of excluded allergens (e.g., [\"peanut\", \"dairy\"]). Only dishes NOT containing these allergens are returned.",
    ),
  search: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe("Substring search on dish name."),
  page: z
    .number()
    .int()
    .min(1)
    .default(1)
    .describe("Page number (1-indexed)."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Dishes per page (max 100)."),
};

export const getMenuSchema = z
  .object(getMenuInputShape)
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minPrice"],
        message: "minPrice cannot be greater than maxPrice",
      });
    }
  })
  .transform((data) => ({
    ...data,
    excludeAllergens: data.allergens ? normalizeAllergens(data.allergens) : [],
  }));

export type GetMenuArgs = z.infer<typeof getMenuSchema>;
