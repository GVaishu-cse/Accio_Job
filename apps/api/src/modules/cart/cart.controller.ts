import type { FastifyReply, FastifyRequest } from "fastify";
import { UnauthorizedError } from "../../shared/errors/app-error.js";
import { ok } from "../../shared/utils/response.js";
import { parseOrThrow } from "../../shared/utils/validation.js";
import {
  addCartItemSchema,
  cartItemIdParamSchema,
  replaceCartRestaurantSchema,
  updateCartItemSchema,
} from "./cart.schemas.js";

function requireUserId(request: FastifyRequest): string {
  if (!request.authUser) {
    throw new UnauthorizedError("Authentication required");
  }
  return request.authUser.id;
}

export async function getCartController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const cart = await request.server.cartService.getCart(userId);
  reply.status(200).send(ok(cart));
}

export async function addCartItemController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const input = parseOrThrow(addCartItemSchema, request.body);
  const { cart, createdNewCart } = await request.server.cartService.addItem(
    userId,
    input,
  );
  reply.status(createdNewCart ? 201 : 200).send(ok(cart));
}

export async function updateCartItemController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { itemId } = parseOrThrow(cartItemIdParamSchema, request.params);
  const input = parseOrThrow(updateCartItemSchema, request.body);
  const cart = await request.server.cartService.updateItemQuantity(
    userId,
    itemId,
    input,
  );
  reply.status(200).send(ok(cart));
}

export async function removeCartItemController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { itemId } = parseOrThrow(cartItemIdParamSchema, request.params);
  const cart = await request.server.cartService.removeItem(userId, itemId);
  reply.status(200).send(ok(cart));
}

export async function clearCartController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const result = await request.server.cartService.clearCart(userId);
  reply.status(200).send(ok(result.cart, { cleared: result.cleared }));
}

export async function replaceCartRestaurantController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const input = parseOrThrow(replaceCartRestaurantSchema, request.body);
  const result = await request.server.cartService.replaceRestaurant(
    userId,
    input,
  );
  reply.status(200).send(
    ok(result.cart, {
      replaced: result.replaced,
      previousRestaurantId: result.previousRestaurantId,
      removedItemsCount: result.removedItemsCount,
    }),
  );
}
