import type { FastifyReply, FastifyRequest } from "fastify";
import { UnauthorizedError } from "../../shared/errors/app-error.js";
import { parseOrThrow } from "../../shared/utils/validation.js";
import {
  addressIdParamSchema,
  createAddressSchema,
  updateAddressSchema,
} from "./addresses.schemas.js";

function requireUserId(request: FastifyRequest): string {
  if (!request.authUser) {
    throw new UnauthorizedError("Authentication required");
  }
  return request.authUser.id;
}

export async function createAddressController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const input = parseOrThrow(createAddressSchema, request.body);
  const address = await request.server.addressesService.createAddress(
    userId,
    input,
  );
  reply.status(201).send({ address });
}

export async function listAddressesController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const addresses = await request.server.addressesService.listAddresses(userId);
  reply.status(200).send({ addresses });
}

export async function getAddressController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { id } = parseOrThrow(addressIdParamSchema, request.params);
  const address = await request.server.addressesService.getAddress(id, userId);
  reply.status(200).send({ address });
}

export async function updateAddressController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { id } = parseOrThrow(addressIdParamSchema, request.params);
  const input = parseOrThrow(updateAddressSchema, request.body);
  const address = await request.server.addressesService.updateAddress(
    id,
    userId,
    input,
  );
  reply.status(200).send({ address });
}

export async function deleteAddressController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { id } = parseOrThrow(addressIdParamSchema, request.params);
  const result = await request.server.addressesService.deleteAddress(id, userId);
  reply.status(200).send(result);
}

export async function setDefaultAddressController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const userId = requireUserId(request);
  const { id } = parseOrThrow(addressIdParamSchema, request.params);
  const address = await request.server.addressesService.setDefaultAddress(
    id,
    userId,
  );
  reply.status(200).send({ address });
}
