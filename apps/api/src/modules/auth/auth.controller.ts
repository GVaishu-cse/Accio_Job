import type { FastifyReply, FastifyRequest } from "fastify";
import { UnauthorizedError } from "../../shared/errors/app-error.js";
import {
  assertTrustedCookieOrigin,
  clearRefreshTokenCookie,
  setRefreshTokenCookie,
} from "../../shared/utils/cookies.js";
import { parseOrThrow } from "../../shared/utils/validation.js";
import {
  loginSchema,
  logoutBodySchema,
  refreshBodySchema,
  registerSchema,
} from "./auth.schemas.js";

function extractSessionContext(request: FastifyRequest) {
  const userAgent = request.headers["user-agent"];
  return {
    userAgent: typeof userAgent === "string" ? userAgent.slice(0, 512) : null,
    ipAddress: request.ip ? request.ip.slice(0, 45) : null,
  };
}

function extractRefreshToken(
  request: FastifyRequest,
  bodyToken?: string,
): { token: string | undefined; fromCookie: boolean } {
  if (bodyToken) {
    return { token: bodyToken, fromCookie: false };
  }
  const cookieName = request.server.appConfig.cookie.refreshCookieName;
  const cookieToken = request.cookies[cookieName];
  return { token: cookieToken, fromCookie: Boolean(cookieToken) };
}

export async function registerController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const input = parseOrThrow(registerSchema, request.body);
  const result = await request.server.authService.register(
    input,
    extractSessionContext(request),
  );
  setRefreshTokenCookie(reply, result.tokens.refreshToken, request.server.appConfig);
  reply.status(201).send(result);
}

export async function loginController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const input = parseOrThrow(loginSchema, request.body);
  const result = await request.server.authService.login(
    input,
    extractSessionContext(request),
  );
  setRefreshTokenCookie(reply, result.tokens.refreshToken, request.server.appConfig);
  reply.status(200).send(result);
}

export async function refreshController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const body = parseOrThrow(refreshBodySchema, request.body);
  const { token, fromCookie } = extractRefreshToken(request, body?.refreshToken);

  if (fromCookie) {
    assertTrustedCookieOrigin(request, request.server.appConfig);
  }

  try {
    const tokens = await request.server.authService.refresh(
      token,
      extractSessionContext(request),
    );
    setRefreshTokenCookie(reply, tokens.refreshToken, request.server.appConfig);
    reply.status(200).send({ tokens });
  } catch (err) {
    if (fromCookie) {
      clearRefreshTokenCookie(reply, request.server.appConfig);
    }
    throw err;
  }
}

export async function logoutController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const body = parseOrThrow(logoutBodySchema, request.body);
  const { token, fromCookie } = extractRefreshToken(request, body?.refreshToken);

  if (fromCookie) {
    assertTrustedCookieOrigin(request, request.server.appConfig);
  }

  const res = await request.server.authService.logout(token);
  clearRefreshTokenCookie(reply, request.server.appConfig);
  reply.status(200).send(res);
}

export async function meController(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!request.authUser) {
    throw new UnauthorizedError("Authentication required");
  }
  const user = await request.server.authService.getCurrentUser(
    request.authUser.id,
  );
  reply.status(200).send({ user });
}
