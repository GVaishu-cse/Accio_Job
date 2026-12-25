import { createHash } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";

const securityPluginImpl: FastifyPluginAsync = async (fastify) => {
  const { appConfig } = fastify;

  // Fail closed in production if wildcard CORS origin is ever configured.
  if (
    appConfig.isProduction &&
    appConfig.corsAllowedOrigins.some((o) => o.trim() === "*")
  ) {
    throw new Error(
      "Wildcard CORS origin '*' is strictly forbidden in production.",
    );
  }

  await fastify.register(helmet, {
    contentSecurityPolicy: appConfig.enableSwagger ? false : undefined,
    crossOriginResourcePolicy: { policy: "same-site" },
    referrerPolicy: { policy: "no-referrer" },
    xContentTypeOptions: true,
    strictTransportSecurity: appConfig.isProduction
      ? { maxAge: 31536000, includeSubDomains: true }
      : false,
  });

  await fastify.register(cors, {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (appConfig.corsAllowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "X-Correlation-Id",
      "Mcp-Session-Id",
      "Last-Event-ID",
      "MCP-Protocol-Version",
    ],
    exposedHeaders: ["Mcp-Session-Id", "X-Request-Id", "X-Correlation-Id", "Retry-After"],
  });

  await fastify.register(cookie);

  await fastify.register(rateLimit, {
    global: true,
    max: appConfig.rateLimit.global.max,
    timeWindow: appConfig.rateLimit.global.timeWindow,
    addHeaders: {
      "x-ratelimit-limit": true,
      "x-ratelimit-remaining": true,
      "x-ratelimit-reset": true,
      "retry-after": true,
    },
    // Key authenticated requests by hashed Bearer token so shared-NAT users stay isolated.
    keyGenerator: (req) => {
      const auth = req.headers.authorization;
      if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
        const tokenHash = createHash("sha256")
          .update(auth.slice(7).trim())
          .digest("hex")
          .slice(0, 16);
        return `tok:${tokenHash}`;
      }
      return `ip:${req.ip}`;
    },
    errorResponseBuilder: (_req, context) => ({
      statusCode: 429,
      code: "RATE_LIMIT_EXCEEDED",
      message: `Too many requests. Retry after ${context.after}.`,
    }),
  });
};

export const securityPlugin = fp(securityPluginImpl, {
  name: "security-plugin",
});
