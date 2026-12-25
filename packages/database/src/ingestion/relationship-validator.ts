import { SUPPORTED_CITIES } from "./schema-validator.js";
import type {
  NormalizedDish,
  NormalizedRestaurant,
  RelationshipValidationResult,
  SupportedCity,
} from "./types.js";

/**
 * Validates referential integrity between dishes and restaurants, ensuring
 * every dish references an existing restaurant ID and tracking distribution
 * across cities and restaurants.
 */
export function validateRelationships(
  restaurants: readonly NormalizedRestaurant[],
  dishes: readonly NormalizedDish[],
): RelationshipValidationResult {
  const restaurantIds = new Set(restaurants.map((r) => r.id));
  const orphanDishes: Array<{ dishId: string; restaurantId: string }> = [];
  const byRestaurant: Record<string, number> = {};

  for (const restaurant of restaurants) {
    byRestaurant[restaurant.id] = 0;
  }

  for (const dish of dishes) {
    if (!restaurantIds.has(dish.restaurant_id)) {
      orphanDishes.push({
        dishId: dish.id,
        restaurantId: dish.restaurant_id,
      });
    } else {
      byRestaurant[dish.restaurant_id] =
        (byRestaurant[dish.restaurant_id] ?? 0) + 1;
    }
  }

  const dishCounts = Object.values(byRestaurant);
  const min = dishCounts.length > 0 ? Math.min(...dishCounts) : 0;
  const max = dishCounts.length > 0 ? Math.max(...dishCounts) : 0;

  const restaurantsByCity: Record<string, number> = {};
  for (const restaurant of restaurants) {
    restaurantsByCity[restaurant.city] =
      (restaurantsByCity[restaurant.city] ?? 0) + 1;
  }

  const missingCities: SupportedCity[] = SUPPORTED_CITIES.filter(
    (city) => (restaurantsByCity[city] ?? 0) === 0,
  );

  return {
    valid: orphanDishes.length === 0,
    orphanDishes,
    dishesPerRestaurant: {
      min,
      max,
      byRestaurant,
    },
    restaurantsByCity,
    missingCities,
  };
}
