import type { AuthenticatedUser } from "../../../shared/types/fastify.js";
import type { PromptUserProfile } from "../prompts/system.prompt.js";

export interface AgentExecutionContext {
  userId: string;
  role: AuthenticatedUser["role"];
  isEvaluationUser: boolean;
  /**
   * Caller's verified Bearer JWT — passed ONLY to the remote MCP client header.
   * Never placed in prompts, tool arguments, conversation records, or logs.
   */
  bearerToken: string;
  profile: PromptUserProfile | null;
  requestId: string;
}
