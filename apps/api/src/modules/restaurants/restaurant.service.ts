import { NotFoundError } from "../../shared/errors/app-error.js";
import {
  buildPaginationMeta,
  type PaginationMeta,
} from "../../shared/utils/response.js";
import type { RestaurantRepository } from "./restaurant.repository.js";
import type {
  ListRestaurantsFilter,
  RestaurantAvailability,
  RestaurantDetail,
  RestaurantEntity,
} from "./restaurant.types.js";

export class RestaurantService {
  constructor(private readonly restaurantRepository: RestaurantRepository) {}

  async listRestaurants(
    filter: ListRestaurantsFilter,
  ): Promise<{ restaurants: RestaurantEntity[]; meta: PaginationMeta }> {
    const { items, total } = await this.restaurantRepository.list(filter);
    return {
      restaurants: items,
      meta: buildPaginationMeta(filter.page, filter.limit, total),
    };
  }

  async getRestaurantById(id: string): Promise<RestaurantDetail> {
    const restaurant = await this.restaurantRepository.findById(id);
    if (!restaurant) {
      throw new NotFoundError(`Restaurant "${id}" not found`);
    }
    const menuSummary = await this.restaurantRepository.getMenuSummary(id);
    return {
      ...restaurant,
      menuSummary,
    };
  }

  async getRestaurantAvailability(id: string): Promise<RestaurantAvailability> {
    const restaurant = await this.restaurantRepository.findById(id);
    if (!restaurant) {
      throw new NotFoundError(`Restaurant "${id}" not found`);
    }
    return {
      restaurantId: restaurant.id,
      name: restaurant.name,
      isOpen: restaurant.isOpen,
      openHours: restaurant.openHours,
      acceptingOrders: restaurant.isOpen,
      reason: restaurant.isOpen
        ? null
        : "Restaurant is currently closed and cannot accept orders.",
    };
  }
}
