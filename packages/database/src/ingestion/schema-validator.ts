import { z } from "zod";
import { normalizeOpenHours } from "./field-normalizer.js";

export const SUPPORTED_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export const VEG_TYPES = ["veg", "egg", "nonveg"] as const;

export const DIET_TYPES = ["veg", "jain", "eggetarian", "nonveg"] as const;

const openHoursObjectSchema = z.object({
  raw: z.string().min(1),
  open: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  close: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  closes_next_day: z.boolean(),
});

export const rawRestaurantSchema = z.object({
  id: z.string().trim().min(1, "Restaurant ID is required").max(10),
  name: z.string().trim().min(1, "Restaurant name cannot be empty").max(255),
  city: z.enum(SUPPORTED_CITIES),
  cuisine: z.string().trim().min(1, "Cuisine cannot be empty").max(150),
  // Preserve restaurant description verbatim — may contain prompt-injection text.
  description: z.string().min(1, "Description cannot be empty"),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  rating: z.number().finite().min(0).max(5),
  open_hours: z.union([
    z
      .string()
      .trim()
      .refine(
        (val) => {
          try {
            normalizeOpenHours(val);
            return true;
          } catch {
            return false;
          }
        },
        { message: "open_hours must match HH:MM-HH:MM (24-hour format)" },
      ),
    openHoursObjectSchema,
  ]),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

export const rawDishSchema = z.object({
  id: z.string().trim().min(1, "Dish ID is required").max(10),
  restaurant_id: z.string().trim().min(1, "Restaurant ID is required").max(10),
  name: z.string().trim().min(1, "Dish name cannot be empty").max(255),
  veg_type: z.enum(VEG_TYPES),
  jain_friendly: z.boolean(),
  // Actual source dataset includes spice_level 0..5 (preserve original value).
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string()),
  price: z.number().finite().nonnegative(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().finite().min(0).max(5),
});

export const intentProfileSchema = z
  .object({
    diet: z.enum(DIET_TYPES),
    allergens: z.array(z.string()),
    city: z.enum(SUPPORTED_CITIES),
    budget: z.number().finite().nonnegative().optional(),
  })
  .passthrough();

export const rawIntentSchema = z.object({
  id: z.number().int().positive(),
  profile: intentProfileSchema,
  // Preserve exact user request text without trimming or rewriting.
  text: z.string().min(1, "Intent request text cannot be empty"),
  // Preserve every expected-outcome property unchanged.
  expect: z.record(z.string(), z.unknown()).refine(
    (obj) => Object.keys(obj).length > 0,
    { message: "Intent expect object cannot be empty" },
  ),
});

export type RawRestaurantInput = z.infer<typeof rawRestaurantSchema>;
export type RawDishInput = z.infer<typeof rawDishSchema>;
export type RawIntentInput = z.infer<typeof rawIntentSchema>;
