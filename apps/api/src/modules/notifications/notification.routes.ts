import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { UnauthorizedError } from "../../shared/errors/app-error.js";
import { ok } from "../../shared/utils/response.js";
import { parseOrThrow } from "../../shared/utils/validation.js";

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const idParamSchema = z.object({
  notificationId: z.string().uuid("Invalid notification ID"),
});

export const notificationRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/api/notifications",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Notifications"],
        summary: "List persistent notifications owned by the authenticated user",
        security: [{ bearerAuth: [] }],
        querystring: {
          type: "object",
          properties: {
            page: { type: "integer", minimum: 1, default: 1 },
            limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
          },
        },
      },
    },
    async (request, reply) => {
      if (!request.authUser) throw new UnauthorizedError("Authentication required");
      const query = parseOrThrow(listQuerySchema, request.query);
      const { notifications, unreadCount, meta } =
        await fastify.notificationService.listForUser(
          request.authUser.id,
          query.page,
          query.limit,
        );
      reply.status(200).send(ok({ notifications, unreadCount }, meta));
    },
  );

  fastify.patch(
    "/api/notifications/:notificationId/read",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Notifications"],
        summary: "Mark one owned notification as read",
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["notificationId"],
          properties: { notificationId: { type: "string", format: "uuid" } },
        },
      },
    },
    async (request, reply) => {
      if (!request.authUser) throw new UnauthorizedError("Authentication required");
      const { notificationId } = parseOrThrow(idParamSchema, request.params);
      const notification = await fastify.notificationService.markRead(
        notificationId,
        request.authUser.id,
      );
      reply.status(200).send(ok({ notification }));
    },
  );

  fastify.patch(
    "/api/notifications/read-all",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Notifications"],
        summary: "Mark all unread notifications owned by the authenticated user as read",
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      if (!request.authUser) throw new UnauthorizedError("Authentication required");
      const result = await fastify.notificationService.markAllRead(
        request.authUser.id,
      );
      reply.status(200).send(ok(result));
    },
  );
};
