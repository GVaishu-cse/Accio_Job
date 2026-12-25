import { z } from "zod";

export const loginFormSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const registerFormSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(255),
  email: z.string().trim().email("Enter a valid email address").max(255),
  phoneNumber: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^\+?[0-9\s-]{7,20}$/.test(val),
      "Enter a valid phone number",
    ),
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(128)
    .refine((v) => /[A-Z]/.test(v), "Include at least one uppercase letter")
    .refine((v) => /[a-z]/.test(v), "Include at least one lowercase letter")
    .refine((v) => /\d/.test(v), "Include at least one number")
    .refine((v) => /[^A-Za-z0-9]/.test(v), "Include at least one symbol"),
});

export const profileFormSchema = z.object({
  diet: z.enum(["VEG", "JAIN", "EGGETARIAN", "NONVEG"]),
  allergens: z.array(z.string().trim().min(1).max(64)).max(50),
  preferredCity: z.string().trim().max(100).nullable(),
  budget: z
    .union([z.number().finite().positive("Budget must be positive").max(1000000), z.null()]),
  spicePreference: z.union([z.number().int().min(0).max(5), z.null()]),
});

export const addressFormSchema = z
  .object({
    label: z.enum(["HOME", "WORK", "OTHER"]),
    recipientName: z.string().trim().min(2, "Recipient name is required").max(255),
    phoneNumber: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s-]{7,20}$/, "Enter a valid phone number"),
    addressLine1: z.string().trim().min(3, "Address line 1 is required").max(255),
    addressLine2: z.string().trim().max(255).optional().nullable(),
    landmark: z.string().trim().max(255).optional().nullable(),
    city: z.string().trim().min(2, "City is required").max(100),
    state: z.string().trim().min(2, "State is required").max(100),
    postalCode: z.string().trim().min(3, "Postal code is required").max(20),
    country: z.string().trim().min(2).max(100).default("India"),
    latitude: z.number().finite().min(-90).max(90).nullable().optional(),
    longitude: z.number().finite().min(-180).max(180).nullable().optional(),
    isDefault: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.country.trim().toLowerCase() === "india" &&
      !/^[1-9][0-9]{5}$/.test(data.postalCode.trim())
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["postalCode"],
        message: "Indian PIN code must be 6 digits",
      });
    }
    const hasLat = data.latitude !== null && data.latitude !== undefined;
    const hasLng = data.longitude !== null && data.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["latitude"],
        message: "Provide both latitude and longitude together",
      });
    }
  });

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4 | 5;
  label: string;
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    digit: boolean;
    special: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
  const score = Object.values(checks).filter(Boolean).length as 0 | 1 | 2 | 3 | 4 | 5;
  const labels = ["", "Weak", "Fair", "Good", "Strong", "Excellent"];
  return {
    score,
    label: labels[score] ?? "",
    checks,
  };
}
