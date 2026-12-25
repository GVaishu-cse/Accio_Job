import type { FastifyPluginAsync } from "fastify";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import fp from "fastify-plugin";

const swaggerPluginImpl: FastifyPluginAsync = async (fastify) => {
  if (!fastify.appConfig.enableSwagger) {
    return;
  }

  await fastify.register(swagger, {
    openapi: {
      openapi: "3.0.3",
      info: {
        title: "Twiggy Genie API, MCP Server & Genie AI Agent",
        description:
          "Phase 6 — Complete backend + Remote MCP Server (/mcp) + Gemini / Vercel AI SDK streaming conversational agent (/api/chat).",
        version: "0.6.0",
      },
      servers: [
        {
          url: `http://localhost:${fastify.appConfig.port}`,
          description: "Local API server",
        },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
            description:
              "Short-lived JWT access token issued by /api/auth/login, /api/auth/register, /api/auth/refresh, or /api/eval/token.",
          },
          refreshCookie: {
            type: "apiKey",
            in: "cookie",
            name: fastify.appConfig.cookie.refreshCookieName,
            description: "HttpOnly refresh token cookie for browser clients.",
          },
        },
      },
      tags: [
        { name: "Health", description: "Service and database health checks" },
        {
          name: "Auth",
          description: "Registration, login, token rotation, logout, and session identity",
        },
        {
          name: "Profile",
          description: "Structured dietary, allergen, city, and budget preferences",
        },
        {
          name: "Addresses",
          description: "User-scoped delivery address management",
        },
        {
          name: "Evaluation",
          description: "Isolated automated evaluation identity token issuance",
        },
        {
          name: "Restaurants",
          description: "Restaurant discovery, details, and availability",
        },
        {
          name: "Menus",
          description: "Restaurant menus, dish details, and dietary/allergen dish search",
        },
        {
          name: "Cart",
          description: "Persistent user-scoped carts with decimal-safe pricing and safety enforcement",
        },
        {
          name: "Orders",
          description:
            "Order preview with one-time hashed confirmation IDs, >₹2,000 high-value approval, atomic checkout, lifecycle tracking, and cancellation",
        },
        {
          name: "MCP",
          description:
            "Remote Streamable HTTP MCP endpoint (/mcp) exposing all 8 mandatory tools with Bearer JWT authentication",
        },
        {
          name: "Chat",
          description:
            "Streaming Gemini AI agent (/api/chat) orchestrating the remote MCP server with persistent conversations",
        },
      ],
    },
  });

  await fastify.register(swaggerUi, {
    routePrefix: "/docs",
    uiConfig: {
      docExpansion: "list",
      deepLinking: false,
    },
  });
};

export const swaggerPlugin = fp(swaggerPluginImpl, {
  name: "swagger-plugin",
});
