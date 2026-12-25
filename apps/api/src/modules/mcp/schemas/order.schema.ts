import { z } from "zod";

export const previewOrderInputShape = {
  addressId: z
    .string()
    .uuid()
    .describe("UUID of a delivery address owned by the authenticated user."),
  specialInstructions: z
    .string()
    .trim()
    .max(500)
    .optional()
    .describe("Optional preparation or delivery instructions."),
};

export const previewOrderSchema = z.object(previewOrderInputShape).strict();

export const placeOrderInputShape = {
  confirmationId: z
    .string()
    .trim()
    .min(16)
    .max(128)
    .describe(
      "Exact one-time confirmationId returned by preview_order after explicit user confirmation.",
    ),
};

export const placeOrderSchema = z.object(placeOrderInputShape).strict();

export const trackOrderInputShape = {
  orderId: z
    .string()
    .uuid()
    .describe("UUID of an order owned by the authenticated user."),
};

export const trackOrderSchema = z.object(trackOrderInputShape).strict();

export const cancelOrderInputShape = {
  orderId: z
    .string()
    .uuid()
    .describe("UUID of an eligible order (PLACED status) owned by the authenticated user."),
  reason: z
    .string()
    .trim()
    .min(3)
    .max(500)
    .describe("Brief cancellation reason provided by the user."),
};

export const cancelOrderSchema = z.object(cancelOrderInputShape).strict();

export type PreviewOrderArgs = z.infer<typeof previewOrderSchema>;
export type PlaceOrderArgs = z.infer<typeof placeOrderSchema>;
export type TrackOrderArgs = z.infer<typeof trackOrderSchema>;
export type CancelOrderArgs = z.infer<typeof cancelOrderSchema>;
