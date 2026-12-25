import type { VegType } from "@twiggy-genie/database";

export interface DishEntity {
  id: string;
  restaurantId: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: string;
  prepMinutes: number;
  rating: string;
}

export interface DishWithRestaurant extends DishEntity {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    isOpen: boolean;
    rating: string;
  };
}

export interface MenuFilter {
  vegType?: VegType;
  jainFriendly?: boolean;
  minPrice?: number;
  maxPrice?: number;
  spiceLevel?: number;
  maxSpiceLevel?: number;
  excludeAllergens: string[];
  search?: string;
  page: number;
  limit: number;
  sortBy: "name" | "price" | "rating" | "prepMinutes" | "spiceLevel";
  sortOrder: "asc" | "desc";
}

export interface GlobalDishSearchFilter extends MenuFilter {
  city?: string;
  onlyOpen?: boolean;
}
