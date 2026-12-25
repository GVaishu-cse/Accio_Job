import { z } from "zod";

export const chatRequestSchema = z
  .object({
    conversationId: z.string().uuid("conversationId must be a valid UUID").optional(),
    message: z
      .string()
      .trim()
      .min(1, "Message cannot be empty")
      .max(4000, "Message must not exceed 4000 characters"),
  })
  .strict();

export const conversationIdParamSchema = z.object({
  id: z.string().uuid("Invalid conversation ID format"),
});

export const listConversationsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
