import { OrderStatus } from "@twiggy-genie/database";
import { z } from "zod";

export const previewOrderSchema = z
  .object({
    addressId: z.string().uuid("addressId must be a valid UUID"),
    specialInstructions: z.string().trim().max(500).optional(),
  })
  .strict();

export const placeOrderSchema = z
  .object({
    confirmationId: z
      .string()
      .trim()
      .min(16, "Invalid confirmationId format")
      .max(128, "Invalid confirmationId format"),
  })
  .strict();

export const confirmationIdParamSchema = z.object({
  confirmationId: z
    .string()
    .trim()
    .min(16, "Invalid confirmationId format")
    .max(128, "Invalid confirmationId format"),
});

export const approveHighValueSchema = z
  .object({
    approved: z.literal(true, {
      errorMap: () => ({
        message: "Explicit approval (approved: true) is required for high-value orders",
      }),
    }),
  })
  .strict();

export const cancelOrderSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, "Please provide a brief cancellation reason")
      .max(500),
  })
  .strict();

export const orderIdParamSchema = z.object({
  orderId: z.string().uuid("Invalid order ID format"),
});

export const listOrdersQuerySchema = z
  .object({
    status: z
      .enum([
        OrderStatus.PLACED,
        OrderStatus.ACCEPTED,
        OrderStatus.PREPARING,
        OrderStatus.OUT_FOR_DELIVERY,
        OrderStatus.DELIVERED,
        OrderStatus.CANCELLED,
      ])
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    fromDate: z.string().datetime({ offset: true }).optional(),
    toDate: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export type PreviewOrderInput = z.infer<typeof previewOrderSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type ApproveHighValueInput = z.infer<typeof approveHighValueSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
