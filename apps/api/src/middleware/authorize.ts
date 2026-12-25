import type { FastifyReply, FastifyRequest } from "fastify";
import type { UserRole } from "@twiggy-genie/database";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../shared/errors/app-error.js";

export function authorize(...allowedRoles: UserRole[]) {
  return async (
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> => {
    if (!request.authUser) {
      throw new UnauthorizedError("Authentication required");
    }
    if (!allowedRoles.includes(request.authUser.role)) {
      throw new ForbiddenError("Insufficient permissions for this resource");
    }
  };
}
