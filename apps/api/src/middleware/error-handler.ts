import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { AppError } from "../shared/errors/app-error.js";

export function errorHandler(
  error: FastifyError | AppError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof AppError) {
    reply.status(error.statusCode).send({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
    return;
  }

  // Handle Fastify built-in validation / rate-limit errors cleanly.
  const maybeFastify = error as FastifyError;
  if (maybeFastify.statusCode === 429) {
    reply.status(429).send({
      success: false,
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: maybeFastify.message || "Too many requests",
      },
    });
    return;
  }

  if (
    maybeFastify.statusCode &&
    maybeFastify.statusCode >= 400 &&
    maybeFastify.statusCode < 500
  ) {
    reply.status(maybeFastify.statusCode).send({
      success: false,
      error: {
        code: maybeFastify.code || "BAD_REQUEST",
        message: maybeFastify.message || "Invalid request",
      },
    });
    return;
  }

  request.log.error({ err: error }, "Unhandled API error");
  reply.status(500).send({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred",
    },
  });
}
