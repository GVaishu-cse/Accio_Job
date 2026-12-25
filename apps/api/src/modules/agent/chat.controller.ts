import type { FastifyReply, FastifyRequest } from "fastify";
import { UnauthorizedError } from "../../shared/errors/app-error.js";
import { ok } from "../../shared/utils/response.js";
import { parseOrThrow } from "../../shared/utils/validation.js";
import {
  chatRequestSchema,
  conversationIdParamSchema,
  listConversationsQuerySchema,
} from "./schemas/chat-request.schema.js";
import type { AgentStreamEvent } from "./types/agent.types.js";

function extractBearerToken(request: FastifyRequest): string {
  const header = request.headers.authorization;
  if (!header) throw new UnauthorizedError("Missing Authorization Bearer token");
  const parts = header.split(" ");
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== "bearer" || !parts[1]) {
    throw new UnauthorizedError("Malformed Authorization header");
  }
  return parts[1];
}

function writeSseEvent(reply: FastifyReply, event: AgentStreamEvent): void {
  if (reply.raw.writableEnded || reply.raw.destroyed) return;
  reply.raw.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

export async function chatStreamController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.authUser) {
    throw new UnauthorizedError("Authentication required");
  }
  const bearerToken = extractBearerToken(request);
  const input = parseOrThrow(chatRequestSchema, request.body);

  // Validate conversation ownership before starting SSE stream so 404 returns cleanly.
  if (input.conversationId) {
    await request.server.conversationService.getConversationWithMessages(
      input.conversationId,
      request.authUser.id,
    );
  }

  // Capture CORS headers set by @fastify/cors BEFORE hijacking reply.raw,
  // because reply.raw.writeHead() bypasses Fastify's response serialization.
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

  const streamAbortController = new AbortController();
  const handleClose = () => {
    if (!reply.raw.writableEnded) {
      streamAbortController.abort();
    }
  };
  reply.raw.on("close", handleClose);

  try {
    await request.server.genieAgent.streamChat({
      userId: request.authUser.id,
      role: request.authUser.role,
      isEvaluationUser: request.authUser.isEvaluationUser,
      bearerToken,
      requestId: request.id,
      conversationId: input.conversationId,
      message: input.message,
      abortSignal: streamAbortController.signal,
      onEvent: (event) => writeSseEvent(reply, event),
    });
  } catch (err) {
    if (!streamAbortController.signal.aborted) {
      writeSseEvent(reply, {
        type: "error",
        code: "CHAT_STREAM_ERROR",
        message:
          err instanceof Error
            ? "An error occurred while processing your message."
            : "Chat stream failed.",
      });
    }
  } finally {
    reply.raw.off("close", handleClose);
    if (!reply.raw.writableEnded) {
      reply.raw.end();
    }
  }
}

export async function listConversationsController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.authUser) throw new UnauthorizedError("Authentication required");
  const query = parseOrThrow(listConversationsQuerySchema, request.query);
  const { conversations, meta } =
    await request.server.conversationService.listConversations(
      request.authUser.id,
      query.page,
      query.limit,
    );
  reply.status(200).send(
    ok(
      conversations.map((c) => ({
        id: c.id,
        title: c.title,
        contextState: c.contextState,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      meta,
    ),
  );
}

export async function getConversationController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.authUser) throw new UnauthorizedError("Authentication required");
  const { id } = parseOrThrow(conversationIdParamSchema, request.params);
  const { conversation, messages } =
    await request.server.conversationService.getConversationWithMessages(
      id,
      request.authUser.id,
    );
  reply.status(200).send(
    ok({
      conversation: {
        id: conversation.id,
        title: conversation.title,
        contextState: conversation.contextState,
        createdAt: conversation.createdAt.toISOString(),
        updatedAt: conversation.updatedAt.toISOString(),
      },
      messages: messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        metadata: m.metadata,
        createdAt: m.createdAt.toISOString(),
      })),
    }),
  );
}

export async function deleteConversationController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.authUser) throw new UnauthorizedError("Authentication required");
  const { id } = parseOrThrow(conversationIdParamSchema, request.params);
  const res = await request.server.conversationService.deleteConversation(
    id,
    request.authUser.id,
  );
  reply.status(200).send(ok(res));
}
