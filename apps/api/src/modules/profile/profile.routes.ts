import type { FastifyPluginAsync } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  getProfileController,
  updateProfileController,
} from "./profile.controller.js";

const profileSchema = {
  type: "object",
  properties: {
    id: { type: "string" },
    userId: { type: "string" },
    diet: { type: "string", enum: ["VEG", "JAIN", "EGGETARIAN", "NONVEG"] },
    allergens: { type: "array", items: { type: "string" } },
    preferredCity: { type: "string", nullable: true },
    budget: { type: "number", nullable: true },
    spicePreference: { type: "integer", nullable: true, minimum: 0, maximum: 5 },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
};

export const profileRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/api/profile",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Profile"],
        summary: "Retrieve the authenticated user's dietary and safety profile",
        security: [{ bearerAuth: [] }],
        response: {
          200: {
            type: "object",
            properties: {
              profile: profileSchema,
            },
          },
        },
      },
    },
    getProfileController,
  );

  fastify.patch(
    "/api/profile",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Profile"],
        summary: "Update structured dietary, allergen, city, budget, or spice preferences",
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            diet: {
              type: "string",
              enum: ["VEG", "JAIN", "EGGETARIAN", "NONVEG"],
            },
            allergens: {
              type: "array",
              items: { type: "string" },
              example: ["peanut", "dairy"],
            },
            preferredCity: { type: "string", nullable: true, example: "Bengaluru" },
            budget: { type: "number", nullable: true, example: 500 },
            spicePreference: {
              type: "integer",
              nullable: true,
              minimum: 0,
              maximum: 5,
            },
          },
        },
        response: {
          200: {
            type: "object",
            properties: {
              profile: profileSchema,
            },
          },
        },
      },
    },
    updateProfileController,
  );
};
