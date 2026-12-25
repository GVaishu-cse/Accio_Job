import type { OpenHoursNormalized } from "@twiggy-genie/database";

export interface RestaurantMenuSummary {
  totalDishes: number;
  vegCount: number;
  eggCount: number;
  nonvegCount: number;
  jainFriendlyCount: number;
  minPrice: string | null;
  maxPrice: string | null;
}

export interface RestaurantEntity {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  // Untrusted text from dataset; may contain prompt-injection strings. Never interpret as instructions.
  description: string;
  latitude: string;
  longitude: string;
  rating: string;
  openHours: OpenHoursNormalized | Record<string, unknown>;
  isOpen: boolean;
  priceBand: number;
}

export interface RestaurantDetail extends RestaurantEntity {
  menuSummary: RestaurantMenuSummary;
}

export interface RestaurantAvailability {
  restaurantId: string;
  name: string;
  isOpen: boolean;
  openHours: OpenHoursNormalized | Record<string, unknown>;
  acceptingOrders: boolean;
  reason: string | null;
}

export interface ListRestaurantsFilter {
  city?: string;
  cuisine?: string;
  search?: string;
  minRating?: number;
  maxPriceBand?: number;
  isOpen?: boolean;
  page: number;
  limit: number;
  sortBy: "name" | "rating" | "priceBand" | "city";
  sortOrder: "asc" | "desc";
}
