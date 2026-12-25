import type { AuthenticatedUser } from "../../../shared/types/fastify.js";
import type { TrustedMcpContext } from "../types/mcp-context.types.js";

export function buildTrustedMcpContext(
  authUser: AuthenticatedUser,
  requestId: string,
): TrustedMcpContext {
  return {
    userId: authUser.id,
    role: authUser.role,
    isEvaluationUser: authUser.isEvaluationUser,
    requestId,
  };
}
