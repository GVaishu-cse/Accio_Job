import type { FastifyReply, FastifyRequest } from "fastify";
import { ok } from "../../shared/utils/response.js";
import { parseOrThrow } from "../../shared/utils/validation.js";
import {
  listRestaurantsQuerySchema,
  restaurantIdParamSchema,
} from "./restaurant.schemas.js";

export async function listRestaurantsController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const query = parseOrThrow(listRestaurantsQuerySchema, request.query);
  const { restaurants, meta } =
    await request.server.restaurantService.listRestaurants(query);
  reply.status(200).send(ok(restaurants, meta));
}

export async function getRestaurantController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const { id } = parseOrThrow(restaurantIdParamSchema, request.params);
  const restaurant =
    await request.server.restaurantService.getRestaurantById(id);
  reply.status(200).send(ok(restaurant));
}

export async function getRestaurantAvailabilityController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const { id } = parseOrThrow(restaurantIdParamSchema, request.params);
  const availability =
    await request.server.restaurantService.getRestaurantAvailability(id);
  reply.status(200).send(ok(availability));
}
