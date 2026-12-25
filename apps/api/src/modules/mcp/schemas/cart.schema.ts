import { z } from "zod";

export const addToCartInputShape = {
  dishId: z
    .string()
    .trim()
    .min(1)
    .max(10)
    .describe("Exact dish ID from get_menu (e.g., D0001)."),
  quantity: z
    .number()
    .int()
    .min(1)
    .max(99)
    .describe("Positive integer quantity to add (1 to 99)."),
};

export const addToCartSchema = z.object(addToCartInputShape).strict();

export const viewCartInputShape = {
  includeDetails: z
    .boolean()
    .optional()
    .default(true)
    .describe("Whether to include detailed dish metadata for each cart item."),
};

export const viewCartSchema = z.object(viewCartInputShape).strict();

export type AddToCartArgs = z.infer<typeof addToCartSchema>;
export type ViewCartArgs = z.infer<typeof viewCartSchema>;
