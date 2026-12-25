import { getMenuSchema } from "../schemas/menu.schema.js";
import type {
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";

export const GET_MENU_TOOL_NAME = "get_menu";
export const GET_MENU_DESCRIPTION =
  "Retrieve a restaurant's menu by exact restaurantId (e.g., R001) with optional filters (vegType, jainFriendly, minPrice, maxPrice, spiceLevel, excluded allergens, search). Passing allergens excludes dishes containing those allergens.";

export async function executeGetMenu(
  rawArgs: unknown,
  _context: TrustedMcpContext,
  deps: McpToolDependencies,
) {
  const args = getMenuSchema.parse(rawArgs);
  const { restaurant, dishes, meta } = await deps.menuService.getRestaurantMenu(
    args.restaurantId,
    {
      vegType: args.vegType,
      jainFriendly: args.jainFriendly,
      minPrice: args.minPrice,
      maxPrice: args.maxPrice,
      spiceLevel: args.spiceLevel,
      excludeAllergens: args.excludeAllergens,
      search: args.search,
      page: args.page,
      limit: args.limit,
      sortBy: "name",
      sortOrder: "asc",
    },
  );

  return {
    restaurant,
    dishes: dishes.map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      vegType: d.vegType,
      jainFriendly: d.jainFriendly,
      spiceLevel: d.spiceLevel,
      allergens: d.allergens,
      prepMinutes: d.prepMinutes,
      rating: d.rating,
    })),
    pagination: meta,
  };
}
