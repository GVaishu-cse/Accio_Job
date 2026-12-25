import { VegType, normalizeAllergens } from "@twiggy-genie/database";
import { z } from "zod";

const booleanQuerySchema = z
  .enum(["true", "false", "1", "0"])
  .transform((val) => val === "true" || val === "1");

/**
 * Parses `allergens` query parameter from either comma-separated string
 * ("peanut,dairy") or repeated query params (["peanut", "dairy"]).
 */
const allergensQuerySchema = z
  .union([z.string(), z.array(z.string())])
  .transform((val) => {
    const raw = Array.isArray(val) ? val : [val];
    return normalizeAllergens(
      raw.flatMap((entry) => entry.split(",")),
    );
  });

const baseMenuFilterShape = {
  vegType: z.enum([VegType.veg, VegType.egg, VegType.nonveg]).optional(),
  jainFriendly: booleanQuerySchema.optional(),
  minPrice: z.coerce.number().finite().nonnegative().optional(),
  maxPrice: z.coerce.number().finite().nonnegative().optional(),
  spiceLevel: z.coerce.number().int().min(0).max(5).optional(),
  maxSpiceLevel: z.coerce.number().int().min(0).max(5).optional(),
  allergens: allergensQuerySchema.optional().default([]),
  search: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  sortBy: z
    .enum(["name", "price", "rating", "prepMinutes", "spiceLevel"])
    .default("name"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
};

function validatePriceBounds(
  data: { minPrice?: number; maxPrice?: number },
  ctx: z.RefinementCtx,
): void {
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
}

export const restaurantMenuQuerySchema = z
  .object(baseMenuFilterShape)
  .strict()
  .superRefine(validatePriceBounds)
  .transform((val) => ({
    vegType: val.vegType,
    jainFriendly: val.jainFriendly,
    minPrice: val.minPrice,
    maxPrice: val.maxPrice,
    spiceLevel: val.spiceLevel,
    maxSpiceLevel: val.maxSpiceLevel,
    excludeAllergens: val.allergens,
    search: val.search,
    page: val.page,
    limit: val.limit,
    sortBy: val.sortBy,
    sortOrder: val.sortOrder,
  }));

export const globalDishSearchQuerySchema = z
  .object({
    ...baseMenuFilterShape,
    city: z.string().trim().min(1).max(100).optional(),
    onlyOpen: booleanQuerySchema.optional(),
  })
  .strict()
  .superRefine(validatePriceBounds)
  .transform((val) => ({
    city: val.city,
    onlyOpen: val.onlyOpen,
    vegType: val.vegType,
    jainFriendly: val.jainFriendly,
    minPrice: val.minPrice,
    maxPrice: val.maxPrice,
    spiceLevel: val.spiceLevel,
    maxSpiceLevel: val.maxSpiceLevel,
    excludeAllergens: val.allergens,
    search: val.search,
    page: val.page,
    limit: val.limit,
    sortBy: val.sortBy,
    sortOrder: val.sortOrder,
  }));

export const dishIdParamSchema = z.object({
  id: z.string().trim().min(1).max(10),
});
