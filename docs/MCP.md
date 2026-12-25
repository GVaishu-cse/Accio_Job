# Twiggy Genie — Remote MCP Server Documentation

## Overview

Twiggy Genie exposes a production-grade **Remote Model Context Protocol (MCP)** server over **Streamable HTTP** (`@modelcontextprotocol/sdk` v1.32.3) inside `@twiggy-genie/api`.

- **Endpoint:** `POST /mcp`, `GET /mcp`, `DELETE /mcp` (production: `https://YOUR_DOMAIN/mcp`)
- **Transport:** Official Streamable HTTP (`StreamableHTTPServerTransport`), stateful principal-bound sessions
- **Health probes (separate from MCP protocol):** `GET /health` (liveness), `GET /health/ready` (MySQL readiness)
- **Authentication:** `Authorization: Bearer <ACCESS_TOKEN>` required on **every** `/mcp` request (compatible with both normal user JWTs and `POST /api/eval/token`).

---

## Authentication & Session Isolation

1. Every `POST`, `GET`, and `DELETE` request to `/mcp` verifies the Bearer JWT signature, `iss`, `aud`, `exp`, and active user status in MySQL.
2. On initialization (`POST /mcp` without `Mcp-Session-Id`), the server creates a dedicated `McpServer` + `StreamableHTTPServerTransport` bound immutably to `authUser.id`.
3. Every subsequent request carrying `Mcp-Session-Id` is re-authenticated and checked against `session.userId === authUser.id`. Cross-user session access returns `403 CROSS_USER_SESSION_FORBIDDEN`.
4. Abandoned sessions expire after `MCP_SESSION_TTL_MS` (default `1800000` ms / 30 min). Active transports close cleanly on graceful shutdown.
5. No tool accepts `userId`, `role`, or `unitPrice` as arguments.

---

## Mandatory Registered Tools (`tools/list`)

All eight tools delegate directly to the existing Phase 3 & Phase 4 services (zero duplicated business logic):

| # | Tool Name | Auth Scope | Purpose |
| --- | --- | --- | --- |
| 1 | `search_restaurants` | Public catalog (JWT required at `/mcp`) | Filter & paginate restaurants (`city`, `cuisine`, `search`, `minRating`, `maxPriceBand`, `isOpen`, `page`, `limit`). Descriptions are flagged as untrusted data. |
| 2 | `get_menu` | Public catalog (JWT required at `/mcp`) | Fetch menu for `restaurantId` with filters (`vegType`, `jainFriendly`, `minPrice`, `maxPrice`, `spiceLevel`, excluded `allergens`, `search`, `page`, `limit`). |
| 3 | `add_to_cart` | Authenticated user | Add `{ dishId, quantity }` — enforces availability, diet, allergens, server-side pricing, single-restaurant cart integrity. |
| 4 | `view_cart` | Authenticated user | Return active cart items, unit prices, subtotals, total, and item count. |
| 5 | `preview_order` | Authenticated user | Validate cart, address, safety & pricing; compute Haversine simulated ETA; return one-time CSPRNG `confirmationId`. |
| 6 | `place_order` | Authenticated user | Atomically consume valid unused confirmation ID to place order (enforces explicit approval above ₹2,000.00). |
| 7 | `track_order` | Order owner | Return status, append-only history, simulated ETA, and `lastUpdatedAt`. |
| 8 | `cancel_order` | Order owner | Cancel eligible `PLACED` order with reason. |

---

## Standardized MCP Error Codes

`AUTHENTICATION_REQUIRED`, `INVALID_ACCESS_TOKEN`, `RESTAURANT_NOT_FOUND`, `RESTAURANT_CLOSED`, `DISH_NOT_FOUND`, `DIET_RESTRICTION`, `ALLERGEN_RESTRICTION`, `CART_EMPTY`, `CART_RESTAURANT_CONFLICT`, `ORDER_CONFIRMATION_INVALID`, `ORDER_CONFIRMATION_EXPIRED`, `ORDER_CONFIRMATION_ALREADY_USED`, `ORDER_CONFIRMATION_REVOKED`, `ORDER_HIGH_VALUE_APPROVAL_REQUIRED`, `ORDER_NOT_FOUND`, `ORDER_CANNOT_CANCEL`, `VALIDATION_ERROR`, `INTERNAL_ERROR`.

Stack traces, SQL errors, Bearer tokens, and raw `confirmationId` values are never exposed or logged.

---

## Example MCP Client Configuration

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:3001/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_ACCESS_OR_EVAL_TOKEN"
      }
    }
  }
}
```

### TypeScript SDK Client Snippet

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const transport = new StreamableHTTPClientTransport(
  new URL("http://localhost:3001/mcp"),
  {
    requestInit: {
      headers: { Authorization: `Bearer ${token}` },
    },
  },
);

const client = new Client({ name: "my-mcp-client", version: "1.0.0" });
await client.connect(transport);
const { tools } = await client.listTools();
```

---

## Local Verification Commands

```powershell
pnpm dev:api
pnpm --filter @twiggy-genie/api test:unit
pnpm --filter @twiggy-genie/api test:integration
```
