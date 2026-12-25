import { AddressLabel } from "@twiggy-genie/database";
import { z } from "zod";
import {
  isValidPostalCode,
  phoneNumberSchema,
} from "../../shared/utils/validation.js";

const addressBaseObject = z.object({
  label: z.enum([AddressLabel.HOME, AddressLabel.WORK, AddressLabel.OTHER]),
  recipientName: z.string().trim().min(2).max(255),
  phoneNumber: phoneNumberSchema,
  addressLine1: z.string().trim().min(3).max(255),
  addressLine2: z.string().trim().max(255).nullable().optional(),
  landmark: z.string().trim().max(255).nullable().optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
  country: z.string().trim().min(2).max(100).default("India"),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  isDefault: z.boolean().optional(),
});

export const createAddressSchema = addressBaseObject
  .strict()
  .superRefine((data, ctx) => {
    if (!isValidPostalCode(data.postalCode, data.country)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["postalCode"],
        message:
          data.country.trim().toLowerCase() === "india"
            ? "Indian postal code must be a valid 6-digit PIN code"
            : "Postal code format is invalid",
      });
    }
    const hasLat = data.latitude !== null && data.latitude !== undefined;
    const hasLng = data.longitude !== null && data.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["latitude"],
        message: "Both latitude and longitude must be provided together",
      });
    }
  });

export const updateAddressSchema = addressBaseObject
  .partial()
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one address field must be provided",
  });

export const addressIdParamSchema = z.object({
  id: z.string().uuid("Invalid address ID format"),
});

export type CreateAddressInput = z.infer<typeof createAddressSchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;
