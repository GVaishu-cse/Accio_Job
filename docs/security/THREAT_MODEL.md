# Twiggy Genie — STRIDE Threat Model

Grounded in the actual Phases 1–12 codebase (`apps/web`, `apps/api`, `packages/database`, `packages/evaluation`, remote `/mcp`, MySQL 8.0.46, Gemini API).

## Trust Boundaries
1. **Browser (`apps/web`) ↔ API (`apps/api`):** Untrusted client input; JWT access tokens kept in memory only; refresh tokens in `HttpOnly`, `SameSite=lax` cookies.
2. **API ↔ Remote MCP (`/mcp`):** Authenticated Bearer JWT validated on every request; MCP sessions bound strictly to authenticated user ID.
3. **API ↔ Gemini LLM:** All retrieved catalog descriptions, dish metadata, and conversation history treated as **untrusted data**.
4. **API ↔ MySQL 8.0.46:** Least-privilege `twiggy_user` account; Prisma parameterized queries and tagged-template `$executeRaw` only.

## STRIDE Analysis

| Category | Component | Attack Scenario | Impact | Severity | Existing Protection | Mitigation / Verification |
| --- | --- | --- | --- | --- | --- | --- |
| **Spoofing** | Auth / `/mcp` | Forged `alg:none` or tampered JWT | Account takeover | CRITICAL | `jose` `jwtVerify` pinned to `algorithms: ["HS256"]`, `issuer`, `audience`, `type` | Verified in `security-hardening.test.ts` |
| **Spoofing** | Refresh cookie | Stolen/reused refresh token | Persistent session hijack | HIGH | SHA-256 hash stored, atomic rotation, family revocation on reuse | Verified in `auth.test.ts` & `api-mysql.test.ts` |
| **Tampering** | Cart / Checkout | Client-supplied price or stale cart checkout | Financial loss | CRITICAL | `BigInt` paise server pricing, `FOR UPDATE` row locks, canonical cart/address snapshots | Verified in `orders-mysql.test.ts` |
| **Tampering** | Database | SQL injection via search/filter params | Data breach/loss | CRITICAL | Prisma ORM + tagged-template `$executeRaw` only (zero string concat) | Audited all 20 raw SQL call sites |
| **Repudiation** | Orders / Security | Disputed order placement or cancellation | Audit gap | MEDIUM | `order_status_history`, `order_cancellations`, `dataset_imports`, structured security events | Persistent MySQL audit tables |
| **Information Disclosure** | Agent / Logs | Leaking `GEMINI_API_KEY`, JWT, DSN, or Argon2 hash | Credential compromise | CRITICAL | `SensitiveDataFilter` (redacts `AIza`, `AQ.`, JWT, DSN, Argon2, `confirmationId`), Fastify log redaction | Verified in `red-team.test.ts` & `chat-events.test.ts` |
| **Information Disclosure** | SSE / APIs | Cross-user order, cart, chat, or notification access | Privacy breach | HIGH | User-scoped DB queries, `(userId, orderId)` `OrderEventBus`, CORS header control | Verified in `notifications-and-tracking.test.ts` |
| **Denial of Service** | API / Gemini | Flooded requests exhausting API/LLM quota | Outage / cost spike | HIGH | `@fastify/rate-limit` keyed by hashed Bearer token or IP, `Retry-After`, `bodyLimit: 1MB`, `CircuitBreaker` | Verified `429` + `Retry-After` in `security-hardening.test.ts` |
| **Elevation of Privilege** | Agent / MCP | Prompt injection triggering `place_order`, diet/allergen bypass, or secret exfil | Unsafe food / unauthorized purchase | CRITICAL | Deterministic backend diet/allergen engine, `ActionPolicyService`, single-use CSPRNG `confirmationId`, `> ₹2,000` separate approval | Verified in `red-team.test.ts` & `packages/evaluation` |

## Residual Risks
- Prompt injection cannot be eliminated 100% at the LLM layer; defense-in-depth bounds impact deterministically in backend code.
- In-process rate limiting and `OrderEventBus` require a shared store (e.g., Redis) for multi-instance horizontal scaling.
