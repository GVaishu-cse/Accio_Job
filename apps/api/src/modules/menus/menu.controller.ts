import type { FastifyReply, FastifyRequest } from "fastify";
import { ok } from "../../shared/utils/response.js";
import { parseOrThrow } from "../../shared/utils/validation.js";
import { restaurantIdParamSchema } from "../restaurants/restaurant.schemas.js";
import {
  dishIdParamSchema,
  globalDishSearchQuerySchema,
  restaurantMenuQuerySchema,
} from "./menu.schemas.js";

export async function getRestaurantMenuController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const { id } = parseOrThrow(restaurantIdParamSchema, request.params);
  const filter = parseOrThrow(restaurantMenuQuerySchema, request.query);
  const { restaurant, dishes, meta } =
    await request.server.menuService.getRestaurantMenu(id, filter);
  reply.status(200).send(ok({ restaurant, dishes }, meta));
}

export async function getDishController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const { id } = parseOrThrow(dishIdParamSchema, request.params);
  const dish = await request.server.menuService.getDishById(id);
  reply.status(200).send(ok(dish));
}

export async function searchDishesController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const filter = parseOrThrow(globalDishSearchQuerySchema, request.query);
  const { dishes, meta } = await request.server.menuService.searchDishes(filter);
  reply.status(200).send(ok(dishes, meta));
}
