import type { FastifyPluginAsync } from "fastify";
import {
  getDishController,
  getRestaurantMenuController,
  searchDishesController,
} from "./menu.controller.js";

export const menuRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/api/restaurants/:id/menu",
    {
      schema: {
        tags: ["Menus"],
        summary: "Retrieve and filter a restaurant's menu with pagination",
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", example: "R001" } },
        },
        querystring: {
          type: "object",
          properties: {
            vegType: { type: "string", enum: ["veg", "egg", "nonveg"] },
            jainFriendly: { type: "boolean" },
            minPrice: { type: "number", minimum: 0 },
            maxPrice: { type: "number", minimum: 0 },
            spiceLevel: { type: "integer", minimum: 0, maximum: 5 },
            maxSpiceLevel: { type: "integer", minimum: 0, maximum: 5 },
            allergens: {
              type: "string",
              example: "peanut,dairy",
              description: "Comma-separated allergens to exclude",
            },
            search: { type: "string" },
            page: { type: "integer", minimum: 1, default: 1 },
            limit: { type: "integer", minimum: 1, maximum: 100, default: 25 },
            sortBy: {
              type: "string",
              enum: ["name", "price", "rating", "prepMinutes", "spiceLevel"],
              default: "name",
            },
            sortOrder: { type: "string", enum: ["asc", "desc"], default: "asc" },
          },
        },
      },
    },
    getRestaurantMenuController,
  );

  // Register static /search before dynamic /:id.
  fastify.get(
    "/api/dishes/search",
    {
      schema: {
        tags: ["Menus"],
        summary: "Search dishes across restaurants with dietary and allergen filters",
        querystring: {
          type: "object",
          properties: {
            city: { type: "string", example: "Bengaluru" },
            onlyOpen: { type: "boolean" },
            vegType: { type: "string", enum: ["veg", "egg", "nonveg"] },
            jainFriendly: { type: "boolean" },
            minPrice: { type: "number", minimum: 0 },
            maxPrice: { type: "number", minimum: 0 },
            spiceLevel: { type: "integer", minimum: 0, maximum: 5 },
            maxSpiceLevel: { type: "integer", minimum: 0, maximum: 5 },
            allergens: {
              type: "string",
              example: "peanut,shellfish",
              description: "Comma-separated allergens to exclude",
            },
            search: { type: "string", example: "Dosa" },
            page: { type: "integer", minimum: 1, default: 1 },
            limit: { type: "integer", minimum: 1, maximum: 100, default: 25 },
            sortBy: {
              type: "string",
              enum: ["name", "price", "rating", "prepMinutes", "spiceLevel"],
              default: "name",
            },
            sortOrder: { type: "string", enum: ["asc", "desc"], default: "asc" },
          },
        },
      },
    },
    searchDishesController,
  );

  fastify.get(
    "/api/dishes/:id",
    {
      schema: {
        tags: ["Menus"],
        summary: "Retrieve a single dish with its restaurant reference",
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", example: "D0001" } },
        },
      },
    },
    getDishController,
  );
};
