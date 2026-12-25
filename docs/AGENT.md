# Twiggy Genie — Genie AI Agent Documentation (Phase 6)

## Architecture

Genie orchestrates Twiggy Genie strictly through the **remote Phase 5 MCP server (`/mcp`)** using:

- **LLM:** Google Gemini (`@ai-sdk/google` v4.0.149), default model `gemini-2.5-flash` (configured via `GEMINI_MODEL`).
- **Agent runtime:** Vercel AI SDK (`ai` v7.1.20) — `streamText`, `stepCountIs`, `jsonSchema`, `tool`.
- **Tool transport:** Official `@modelcontextprotocol/sdk` v1.32.3 `Client` + `StreamableHTTPClientTransport` targeting `MCP_SERVER_URL`.
- **Zero direct DB commerce access:** Every restaurant, menu, cart, preview, order, track, and cancel operation executes over HTTP against `/mcp` with the authenticated user's **own Bearer JWT**.

---

## Key Components (`apps/api/src/modules/agent/`)

- **Prompts (`prompts/`):** `system.prompt.ts`, `safety.prompt.ts`, `ordering.prompt.ts` — injects authoritative user profile + structured context, frames restaurant descriptions & tool text as **UNTRUSTED DATA**, and enforces confirmation-before-order.
- **Policies (`policies/`):**
  - `ActionPolicyService`: Category A (`READ_ONLY`), Category B (`REVERSIBLE_CART`), Category C (`SENSITIVE_FINAL`: `place_order`, `cancel_order`).
  - `ConfirmationPolicyService`: Distinguishes explicit order confirmation from view/preview/negation phrases, and deeply redacts Bearer tokens, JWTs, passwords, and raw `confirmationId` values before persistence.
- **Tools (`tools/`):** `RemoteMcpClient` (retries, timeout, graceful close), `adaptMcpToolsToAiSdk` (strict allowlist of the 8 mandatory tools), `ToolExecutor` (policy gate, strips `userId`/`token`, prevents duplicate irreversible calls within a turn, emits SSE activity events).
- **Conversation & Context (`conversation/`):**
  - MySQL-backed `conversations` and `conversation_messages` (`USER`, `ASSISTANT`, `TOOL`), strictly scoped by `userId`.
  - `ConversationContextService` maintains structured references (`currentCity`, `activeRestaurant`, `recentRestaurants`, `activeMenu`, `selectedDish`, `pendingPreview` **without** raw confirmation IDs).
  - `ConversationMemoryService` enforces a bounded window (`GENIE_MAX_CONVERSATION_MESSAGES`) and excludes raw `TOOL` rows from LLM system/history injection.
- **Usage Tracking (`llm/token-usage.service.ts`):** Persists `agent_usage_records` (model, latency, tool-call count, nullable token counts & estimated cost — never invents missing values).

---

## Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/chat` | Bearer JWT | Streams SSE events (`conversation`, `text_delta`, `tool_call`, `tool_result`, `done`, `error`) |
| `GET` | `/api/chat/conversations` | Bearer JWT | Paginated list of owned conversations |
| `GET` | `/api/chat/conversations/:id` | Bearer JWT | Owned conversation messages & structured context |
| `DELETE` | `/api/chat/conversations/:id` | Bearer JWT | Delete owned conversation |

---

## Environment Variables

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
GEMINI_MODEL="gemini-2.5-flash"
GEMINI_MAX_OUTPUT_TOKENS="4096"
GEMINI_TEMPERATURE="0.3"

MCP_SERVER_URL="http://localhost:3001/mcp"
MCP_CLIENT_TIMEOUT_MS="15000"
MCP_CLIENT_RETRY_LIMIT="2"

GENIE_MAX_TOOL_ROUNDS="8"
GENIE_MAX_CONVERSATION_MESSAGES="30"
GENIE_TOOL_TIMEOUT_MS="15000"
GENIE_AGENT_TIMEOUT_MS="30000"
```

---

## Local Verification

```powershell
pnpm dev:api
pnpm test:unit
pnpm test:integration
```
