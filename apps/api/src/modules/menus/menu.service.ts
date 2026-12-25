import { NotFoundError } from "../../shared/errors/app-error.js";
import {
  buildPaginationMeta,
  type PaginationMeta,
} from "../../shared/utils/response.js";
import type { RestaurantRepository } from "../restaurants/restaurant.repository.js";
import type { MenuRepository } from "./menu.repository.js";
import type {
  DishEntity,
  DishWithRestaurant,
  GlobalDishSearchFilter,
  MenuFilter,
} from "./menu.types.js";

export class MenuService {
  constructor(
    private readonly menuRepository: MenuRepository,
    private readonly restaurantRepository: RestaurantRepository,
  ) {}

  async getRestaurantMenu(
    restaurantId: string,
    filter: MenuFilter,
  ): Promise<{
    restaurant: { id: string; name: string; city: string; isOpen: boolean };
    dishes: DishEntity[];
    meta: PaginationMeta;
  }> {
    const restaurant = await this.restaurantRepository.findById(restaurantId);
    if (!restaurant) {
      throw new NotFoundError(`Restaurant "${restaurantId}" not found`);
    }

    const { items, total } = await this.menuRepository.getRestaurantMenu(
      restaurantId,
      filter,
    );

    return {
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        isOpen: restaurant.isOpen,
      },
      dishes: items,
      meta: buildPaginationMeta(filter.page, filter.limit, total),
    };
  }

  async getDishById(id: string): Promise<DishWithRestaurant> {
    const dish = await this.menuRepository.findDishById(id);
    if (!dish) {
      throw new NotFoundError(`Dish "${id}" not found`);
    }
    return dish;
  }

  async searchDishes(
    filter: GlobalDishSearchFilter,
  ): Promise<{ dishes: DishWithRestaurant[]; meta: PaginationMeta }> {
    const { items, total } = await this.menuRepository.searchDishes(filter);
    return {
      dishes: items,
      meta: buildPaginationMeta(filter.page, filter.limit, total),
    };
  }
}
