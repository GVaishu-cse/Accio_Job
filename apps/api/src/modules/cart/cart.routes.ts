import type { FastifyPluginAsync } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  addCartItemController,
  clearCartController,
  getCartController,
  removeCartItemController,
  replaceCartRestaurantController,
  updateCartItemController,
} from "./cart.controller.js";

export const cartRoutes: FastifyPluginAsync = async (fastify) => {
  const writeRateLimit = {
    max: Math.max(fastify.appConfig.rateLimit.global.max, 30),
    timeWindow: fastify.appConfig.rateLimit.global.timeWindow,
  };

  fastify.get(
    "/api/cart",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Cart"],
        summary: "Retrieve the authenticated user's active cart with server-computed totals",
        security: [{ bearerAuth: [] }],
      },
    },
    getCartController,
  );

  fastify.post(
    "/api/cart/items",
    {
      preHandler: [authenticate],
      config: { rateLimit: writeRateLimit },
      schema: {
        tags: ["Cart"],
        summary: "Add a dish to the active cart (enforces availability, diet, and allergens)",
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["dishId", "quantity"],
          additionalProperties: false,
          properties: {
            dishId: { type: "string", example: "D0001" },
            quantity: { type: "integer", minimum: 1, maximum: 99, example: 2 },
          },
        },
      },
    },
    addCartItemController,
  );

  fastify.patch(
    "/api/cart/items/:itemId",
    {
      preHandler: [authenticate],
      config: { rateLimit: writeRateLimit },
      schema: {
        tags: ["Cart"],
        summary: "Update quantity for an owned cart item (re-checks availability & safety)",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["itemId"],
          properties: { itemId: { type: "string", format: "uuid" } },
        },
        body: {
          type: "object",
          required: ["quantity"],
          additionalProperties: false,
          properties: {
            quantity: { type: "integer", minimum: 1, maximum: 99, example: 3 },
          },
        },
      },
    },
    updateCartItemController,
  );

  fastify.delete(
    "/api/cart/items/:itemId",
    {
      preHandler: [authenticate],
      config: { rateLimit: writeRateLimit },
      schema: {
        tags: ["Cart"],
        summary: "Remove an item from the authenticated user's active cart",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["itemId"],
          properties: { itemId: { type: "string", format: "uuid" } },
        },
      },
    },
    removeCartItemController,
  );

  fastify.delete(
    "/api/cart",
    {
      preHandler: [authenticate],
      config: { rateLimit: writeRateLimit },
      schema: {
        tags: ["Cart"],
        summary: "Clear the authenticated user's active cart",
        security: [{ bearerAuth: [] }],
      },
    },
    clearCartController,
  );

  fastify.post(
    "/api/cart/replace-restaurant",
    {
      preHandler: [authenticate],
      config: { rateLimit: writeRateLimit },
      schema: {
        tags: ["Cart"],
        summary:
          "Explicitly abandon the current cart items and start a new cart at another restaurant",
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["dishId", "quantity", "confirmReplace"],
          additionalProperties: false,
          properties: {
            dishId: { type: "string", example: "D0026" },
            quantity: { type: "integer", minimum: 1, maximum: 99, example: 1 },
            confirmReplace: { type: "boolean", enum: [true], example: true },
          },
        },
      },
    },
    replaceCartRestaurantController,
  );
};
