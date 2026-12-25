import { z } from "zod";
import { normalizeEmail } from "../../shared/utils/email.js";
import { phoneNumberSchema } from "../../shared/utils/validation.js";

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(128, "Password must not exceed 128 characters")
  .refine((val) => /[A-Z]/.test(val), {
    message: "Password must include at least one uppercase letter",
  })
  .refine((val) => /[a-z]/.test(val), {
    message: "Password must include at least one lowercase letter",
  })
  .refine((val) => /\d/.test(val), {
    message: "Password must include at least one digit",
  })
  .refine((val) => /[^A-Za-z0-9]/.test(val), {
    message: "Password must include at least one special character",
  });

const emailSchema = z
  .string()
  .trim()
  .email("A valid email address is required")
  .max(255)
  .transform(normalizeEmail);

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(255),
    email: emailSchema,
    password: passwordSchema,
    phoneNumber: phoneNumberSchema.nullable().optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, "Password is required").max(128),
  })
  .strict();

export const refreshBodySchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .strict()
  .optional();

export const logoutBodySchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .strict()
  .optional();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
