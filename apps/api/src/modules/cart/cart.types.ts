import type { CartStatus, VegType } from "@twiggy-genie/database";

export interface CartRestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  isOpen: boolean;
}

export interface CartDishSummary {
  id: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  prepMinutes: number;
  rating: string;
}

export interface CartItemRecord {
  id: string;
  cartId: string;
  dishId: string;
  quantity: number;
  unitPrice: string;
  dish: CartDishSummary;
  createdAt: Date;
  updatedAt: Date;
}

export interface CartRecord {
  id: string;
  userId: string;
  restaurantId: string;
  status: CartStatus;
  restaurant: CartRestaurantSummary;
  items: CartItemRecord[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CartItemView {
  id: string;
  dishId: string;
  quantity: number;
  unitPrice: string;
  subtotal: string;
  dish: CartDishSummary;
}

export interface CartView {
  id: string | null;
  status: CartStatus | "EMPTY";
  restaurant: CartRestaurantSummary | null;
  items: CartItemView[];
  subtotal: string;
  itemCount: number;
  updatedAt: string | null;
}
