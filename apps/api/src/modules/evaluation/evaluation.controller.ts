import type { FastifyReply, FastifyRequest } from "fastify";
import { parseOrThrow } from "../../shared/utils/validation.js";
import { evalTokenRequestSchema } from "./evaluation.schemas.js";

export async function issueEvalTokenController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const input = parseOrThrow(evalTokenRequestSchema, request.body);
  const result = await request.server.evaluationService.issueEvaluationToken(
    input,
  );
  // Return strictly { token } to match the automated evaluator contract.
  reply.status(200).send({ token: result.token });
}
