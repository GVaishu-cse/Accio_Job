import { z } from "zod";

const quantitySchema = z
  .number()
  .int("Quantity must be an integer")
  .min(1, "Quantity must be at least 1")
  .max(99, "Quantity cannot exceed 99 per item");

/**
 * Strictly rejects any client-supplied dietary override, userId, role, or unitPrice.
 */
export const addCartItemSchema = z
  .object({
    dishId: z.string().trim().min(1, "dishId is required").max(10),
    quantity: quantitySchema,
  })
  .strict();

export const updateCartItemSchema = z
  .object({
    quantity: quantitySchema,
  })
  .strict();

export const cartItemIdParamSchema = z.object({
  itemId: z.string().uuid("Invalid cart item ID format"),
});

export const replaceCartRestaurantSchema = z
  .object({
    dishId: z.string().trim().min(1, "dishId is required").max(10),
    quantity: quantitySchema,
    confirmReplace: z.literal(true, {
      errorMap: () => ({
        message:
          "Explicit confirmation (confirmReplace: true) is required to replace the cart restaurant and remove existing items",
      }),
    }),
  })
  .strict();

export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type ReplaceCartRestaurantInput = z.infer<
  typeof replaceCartRestaurantSchema
>;
