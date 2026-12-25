import type { FastifyReply, FastifyRequest } from "fastify";
import { UnauthorizedError } from "../../shared/errors/app-error.js";
import { parseOrThrow } from "../../shared/utils/validation.js";
import { updateProfileSchema } from "./profile.schemas.js";

export async function getProfileController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.authUser) {
    throw new UnauthorizedError("Authentication required");
  }
  const profile = await request.server.profileService.getProfile(
    request.authUser.id,
  );
  reply.status(200).send({ profile });
}

export async function updateProfileController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.authUser) {
    throw new UnauthorizedError("Authentication required");
  }
  const input = parseOrThrow(updateProfileSchema, request.body);
  const profile = await request.server.profileService.updateProfile(
    request.authUser.id,
    input,
  );
  reply.status(200).send({ profile });
}
