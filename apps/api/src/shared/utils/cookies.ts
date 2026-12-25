import type { FastifyReply, FastifyRequest } from "fastify";
import type { AppConfig } from "../../config/env.js";
import { ForbiddenError } from "../errors/app-error.js";
import { parseDurationToMs } from "./validation.js";

export function setRefreshTokenCookie(
  reply: FastifyReply,
  token: string,
  config: AppConfig,
): void {
  const maxAgeSeconds = Math.floor(
    parseDurationToMs(config.jwt.refreshExpiresIn) / 1000,
  );
  reply.setCookie(config.cookie.refreshCookieName, token, {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: "/api/auth",
    maxAge: maxAgeSeconds,
    ...(config.cookie.domain ? { domain: config.cookie.domain } : {}),
  });
}

export function clearRefreshTokenCookie(
  reply: FastifyReply,
  config: AppConfig,
): void {
  reply.clearCookie(config.cookie.refreshCookieName, {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: "/api/auth",
    ...(config.cookie.domain ? { domain: config.cookie.domain } : {}),
  });
}

/**
 * CSRF protection for cookie-authenticated state-changing auth routes (/refresh, /logout).
 * When a browser sends an Origin or Referer header along with the HttpOnly refresh cookie,
 * verify that it matches the configured CORS_ALLOWED_ORIGINS allowlist.
 */
export function assertTrustedCookieOrigin(
  request: FastifyRequest,
  config: AppConfig,
): void {
  const originHeader = request.headers.origin;
  const refererHeader = request.headers.referer;

  if (!originHeader && !refererHeader) {
    // Non-browser client or same-origin request without Origin header.
    return;
  }

  let requestOrigin: string | null = null;
  if (originHeader) {
    requestOrigin = originHeader;
  } else if (refererHeader) {
    try {
      requestOrigin = new URL(refererHeader).origin;
    } catch {
      throw new ForbiddenError("Invalid Referer header for cookie-based auth request");
    }
  }

  if (requestOrigin && !config.corsAllowedOrigins.includes(requestOrigin)) {
    throw new ForbiddenError("Untrusted origin for cookie-based auth request");
  }
}
