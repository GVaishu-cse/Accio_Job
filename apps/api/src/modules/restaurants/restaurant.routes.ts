import type { FastifyPluginAsync } from "fastify";
import {
  getRestaurantAvailabilityController,
  getRestaurantController,
  listRestaurantsController,
} from "./restaurant.controller.js";

export const restaurantRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/api/restaurants",
    {
      schema: {
        tags: ["Restaurants"],
        summary: "List and filter restaurants with pagination",
        querystring: {
          type: "object",
          properties: {
            city: { type: "string", example: "Bengaluru" },
            cuisine: { type: "string", example: "South Indian" },
            search: { type: "string", example: "Dosa" },
            minRating: { type: "number", minimum: 0, maximum: 5 },
            maxPriceBand: { type: "integer", minimum: 1, maximum: 4 },
            isOpen: { type: "boolean", example: true },
            page: { type: "integer", minimum: 1, default: 1 },
            limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
            sortBy: {
              type: "string",
              enum: ["name", "rating", "priceBand", "city"],
              default: "rating",
            },
            sortOrder: { type: "string", enum: ["asc", "desc"], default: "desc" },
          },
        },
      },
    },
    listRestaurantsController,
  );

  fastify.get(
    "/api/restaurants/:id",
    {
      schema: {
        tags: ["Restaurants"],
        summary: "Get restaurant details and menu summary",
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", example: "R001" } },
        },
      },
    },
    getRestaurantController,
  );

  fastify.get(
    "/api/restaurants/:id/availability",
    {
      schema: {
        tags: ["Restaurants"],
        summary: "Check restaurant open/closed status and order acceptance",
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", example: "R001" } },
        },
      },
    },
    getRestaurantAvailabilityController,
  );
};
