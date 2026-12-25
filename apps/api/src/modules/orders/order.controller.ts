import type { FastifyReply, FastifyRequest } from "fastify";
import { UnauthorizedError } from "../../shared/errors/app-error.js";
import { ok } from "../../shared/utils/response.js";
import { parseOrThrow } from "../../shared/utils/validation.js";
import {
  approveHighValueSchema,
  cancelOrderSchema,
  confirmationIdParamSchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
  placeOrderSchema,
  previewOrderSchema,
} from "./order.schemas.js";

function requireUserId(request: FastifyRequest): string {
  if (!request.authUser) {
    throw new UnauthorizedError("Authentication required");
  }
  return request.authUser.id;
}

export async function previewOrderController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const input = parseOrThrow(previewOrderSchema, request.body);
  const preview = await request.server.orderService.previewOrder(userId, input);
  reply.status(200).send(ok(preview));
}

export async function approveHighValueController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { confirmationId } = parseOrThrow(
    confirmationIdParamSchema,
    request.params,
  );
  parseOrThrow(approveHighValueSchema, request.body);
  const result = await request.server.orderService.approveHighValueOrder(
    userId,
    confirmationId,
  );
  reply.status(200).send(ok(result));
}

export async function placeOrderController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { confirmationId } = parseOrThrow(placeOrderSchema, request.body);
  const order = await request.server.orderService.placeOrder(
    userId,
    confirmationId,
  );
  reply.status(201).send(ok(order));
}

export async function listOrdersController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const query = parseOrThrow(listOrdersQuerySchema, request.query);
  const { orders, meta } = await request.server.orderService.listOrders(userId, {
    status: query.status,
    page: query.page,
    limit: query.limit,
    fromDate: query.fromDate ? new Date(query.fromDate) : undefined,
    toDate: query.toDate ? new Date(query.toDate) : undefined,
  });
  reply.status(200).send(ok(orders, meta));
}

export async function getOrderController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { orderId } = parseOrThrow(orderIdParamSchema, request.params);
  const order = await request.server.orderService.getOrder(userId, orderId);
  reply.status(200).send(ok(order));
}

export async function trackOrderController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { orderId } = parseOrThrow(orderIdParamSchema, request.params);
  const tracking = await request.server.orderService.trackOrder(userId, orderId);
  reply.status(200).send(ok(tracking));
}

export async function orderEventsController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { orderId } = parseOrThrow(orderIdParamSchema, request.params);

  // Verify ownership and fetch authoritative snapshot BEFORE hijacking stream.
  const initialSnapshot = await request.server.orderService.trackOrder(
    userId,
    orderId,
  );

  // Preserve CORS headers set by @fastify/cors before calling reply.raw.writeHead().
  const corsHeaders: Record<string, string> = {};
  const existingHeaders = reply.getHeaders();
  for (const [key, value] of Object.entries(existingHeaders)) {
    if (value !== undefined && key.toLowerCase().startsWith("access-control-")) {
      corsHeaders[key] = Array.isArray(value) ? value.join(", ") : String(value);
    }
  }
  const requestOrigin = request.headers.origin;
  if (
    requestOrigin &&
    !corsHeaders["access-control-allow-origin"] &&
    request.server.appConfig.corsAllowedOrigins.includes(requestOrigin)
  ) {
    corsHeaders["Access-Control-Allow-Origin"] = requestOrigin;
    corsHeaders["Access-Control-Allow-Credentials"] = "true";
    corsHeaders["Vary"] = "Origin";
  }

  reply.hijack();
  reply.raw.writeHead(200, {
    ...corsHeaders,
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  const writeEvent = (eventName: string, payload: unknown) => {
    if (reply.raw.writableEnded || reply.raw.destroyed) return;
    reply.raw.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  writeEvent("snapshot", { type: "snapshot", tracking: initialSnapshot });

  const unsubscribe = request.server.orderEventBus.subscribe(
    orderId,
    userId,
    () => {
      void request.server.orderService
        .trackOrder(userId, orderId)
        .then((latest) => {
          writeEvent("order_update", { type: "order_update", tracking: latest });
        })
        .catch(() => {
          // Ignore errors after order removal or client teardown.
        });
    },
  );

  const keepalive = setInterval(() => {
    if (reply.raw.writableEnded || reply.raw.destroyed) return;
    reply.raw.write(": keepalive\n\n");
  }, 15_000);
  keepalive.unref();

  const cleanup = () => {
    clearInterval(keepalive);
    unsubscribe();
    if (!reply.raw.writableEnded) {
      reply.raw.end();
    }
  };
  reply.raw.on("close", cleanup);
}

export async function cancelOrderController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { orderId } = parseOrThrow(orderIdParamSchema, request.params);
  const input = parseOrThrow(cancelOrderSchema, request.body);
  const order = await request.server.orderService.cancelOrder(
    userId,
    orderId,
    input,
  );
  reply.status(200).send(ok(order));
}
