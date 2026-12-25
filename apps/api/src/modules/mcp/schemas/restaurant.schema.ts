import { z } from "zod";

export const searchRestaurantsInputShape = {
  city: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe("Filter by Indian city (e.g., Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune)."),
  cuisine: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .optional()
    .describe("Filter by cuisine substring (e.g., South Indian, North Indian, Biryani)."),
  search: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe("Keyword search across restaurant name, cuisine, and city."),
  minRating: z
    .number()
    .finite()
    .min(0)
    .max(5)
    .optional()
    .describe("Minimum rating threshold (0 to 5)."),
  maxPriceBand: z
    .number()
    .int()
    .min(1)
    .max(4)
    .optional()
    .describe("Maximum price band (1 = budget, 4 = fine dining)."),
  isOpen: z
    .boolean()
    .optional()
    .describe("Filter by open/closed status. Closed restaurants cannot accept orders."),
  page: z
    .number()
    .int()
    .min(1)
    .default(1)
    .describe("Page number (1-indexed)."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(10)
    .describe("Results per page (max 50)."),
};

export const searchRestaurantsSchema = z
  .object(searchRestaurantsInputShape)
  .strict();

export type SearchRestaurantsArgs = z.infer<typeof searchRestaurantsSchema>;
