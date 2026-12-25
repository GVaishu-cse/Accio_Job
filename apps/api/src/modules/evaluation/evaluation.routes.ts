import type { FastifyPluginAsync } from "fastify";
import { issueEvalTokenController } from "./evaluation.controller.js";

export const evaluationRoutes: FastifyPluginAsync = async (fastify) => {
  const { eval: evalLimit } = fastify.appConfig.rateLimit;

  fastify.post(
    "/api/eval/token",
    {
      config: { rateLimit: evalLimit },
      schema: {
        tags: ["Evaluation"],
        summary: "Create an isolated evaluation user and return a Bearer JWT token",
        body: {
          type: "object",
          required: ["diet", "allergens", "city"],
          additionalProperties: false,
          properties: {
            diet: {
              type: "string",
              enum: ["veg", "jain", "eggetarian", "nonveg"],
              example: "veg",
            },
            allergens: {
              type: "array",
              items: { type: "string" },
              example: ["peanut"],
            },
            city: { type: "string", example: "Bengaluru" },
            budget: { type: "number", example: 500 },
          },
        },
        response: {
          200: {
            type: "object",
            required: ["token"],
            additionalProperties: false,
            properties: {
              token: { type: "string" },
            },
          },
        },
      },
    },
    issueEvalTokenController,
  );
};
