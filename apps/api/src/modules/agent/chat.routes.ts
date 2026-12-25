import type { FastifyPluginAsync } from "fastify";
import { authenticate } from "../../middleware/authenticate.js";
import {
  chatStreamController,
  deleteConversationController,
  getConversationController,
  listConversationsController,
} from "./chat.controller.js";

export const chatRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post(
    "/api/chat",
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          max: Math.max(fastify.appConfig.rateLimit.global.max, 30),
          timeWindow: fastify.appConfig.rateLimit.global.timeWindow,
        },
      },
      schema: {
        tags: ["Chat"],
        summary:
          "Send a message to Genie AI Agent and receive a real-time SSE stream of text and MCP tool activity",
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["message"],
          additionalProperties: false,
          properties: {
            conversationId: { type: "string", format: "uuid" },
            message: {
              type: "string",
              minLength: 1,
              maxLength: 4000,
              example: "Find vegetarian restaurants in Bengaluru",
            },
          },
        },
      },
    },
    chatStreamController,
  );

  fastify.get(
    "/api/chat/conversations",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Chat"],
        summary: "List conversations owned by the authenticated user",
        security: [{ bearerAuth: [] }],
        querystring: {
          type: "object",
          properties: {
            page: { type: "integer", minimum: 1, default: 1 },
            limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
        },
      },
    },
    listConversationsController,
  );

  fastify.get(
    "/api/chat/conversations/:id",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Chat"],
        summary: "Retrieve conversation messages and structured context for an owned conversation",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", format: "uuid" } },
        },
      },
    },
    getConversationController,
  );

  fastify.delete(
    "/api/chat/conversations/:id",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Chat"],
        summary: "Delete an owned conversation",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", format: "uuid" } },
        },
      },
    },
    deleteConversationController,
  );
};
