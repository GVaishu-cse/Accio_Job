# Twiggy Genie — Security Architecture & Audit Report (Phase 7)

## Threat Model & Trust Boundaries

1. **Untrusted inputs:** User prompts, restaurant descriptions (dataset intentionally contains 8 prompt-injection samples: `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`), dish text, tool outputs, external MCP responses, and stored `TOOL` history.
2. **Trusted authority:** Backend Fastify services, Prisma/MySQL transactions, verified JWT claims, and the user's authoritative `user_profiles` row.
3. **Core principle:** System prompts are **never** the sole security control. Every safety, ownership, pricing, confirmation, and high-value approval check is enforced deterministically in backend code.

---

## Security Audit Findings (Phases 1–6) & Fixes Applied

| ID | Severity | Finding | Remediation |
| --- | --- | --- | --- |
| SEC-01 | **HIGH** | `ToolExecutor` forwarded raw tool outputs into Gemini context without byte-size caps, secret/API-key/DSN/hash redaction, or indirect prompt-injection framing. | Added `ResponseValidator`, `SensitiveDataFilter`, and `UntrustedContentProcessor` inside `ToolExecutor`. |
| SEC-02 | **HIGH** | `ToolExecutor` did not cap incoming tool argument byte size or strip `role`/`unitPrice` alongside `userId`/`token`. | Added `GENIE_MAX_TOOL_ARGUMENT_BYTES` enforcement and strips `userId`, `token`, `authorization`, `role`, `unitPrice`. |
| SEC-03 | **HIGH** | `ConfirmationPolicyService` regex could match `"confirm"`/`"yes"` inside an adversarial prompt-injection message. | `ConfirmationPolicyService` now rejects any message flagged by `InjectionDetector`. Phase 4 backend remains the final unbypassable gate. |
| SEC-04 | **MEDIUM** | Allergen comparison did not map unambiguous plural forms (e.g. `peanuts` ↔ `peanut`, `tree_nuts` ↔ `tree_nut`). | Added controlled synonym table in `AllergenPolicyService` (no fuzzy matching; `peanut` and `tree_nut` remain distinct) and wired into `FoodSafetyService`. |
| SEC-05 | **MEDIUM** | Security events were logged ad hoc without a typed, redacted security event service. | Added centralized `SecurityEventService` emitting structured redacted events (`PROMPT_INJECTION_DETECTED`, `UNAUTHORIZED_TOOL_CALL`, `DIET_RESTRICTION_BLOCKED`, `ALLERGEN_RESTRICTION_BLOCKED`, `ORDER_CONFIRMATION_REJECTED`, `HIGH_VALUE_APPROVAL_REQUIRED`, `TOOL_OUTPUT_FILTERED`, `TOOL_ARGUMENT_REJECTED`). |
| SEC-06 | **LOW** | Restaurant/dish names interpolated into structured prompt context did not strip non-printable control characters. | Added `sanitizeUntrustedText()` in `buildGenieSystemPrompt()`. |

---

## Defense-in-Depth Layers

1. **Input validation:** Strict Zod `.strict()` schemas, size limits (`GENIE_MAX_INPUT_LENGTH`, `GENIE_MAX_TOOL_ARGUMENT_BYTES`), control-char sanitization.
2. **Authentication & isolation:** Bearer JWT (`iss`, `aud`, `exp`, signature) verified on every REST, `/mcp`, and `/api/chat` request; principal-bound MCP sessions (`403` on cross-user hijack); DB-scoped ownership on profiles, addresses, carts, orders, and conversations.
3. **Evaluation user isolation:** Fresh UUID identity per `POST /api/eval/token` call, `isEvaluationUser = true`, zero shared carts/orders/sessions, identical safety enforcement.
4. **Prompt-injection resilience:** Explicit instruction/data separation, `TOOL` audit rows excluded from model history, `InjectionDetector` + `_securityNotice` framing on suspicious retrieved content. **All 8 dataset prompt-injection samples remain preserved verbatim.**
5. **Deterministic food safety:** Backend `FoodSafetyService` + `AllergenPolicyService` enforce `VEG`, `JAIN`, `EGGETARIAN`, `NONVEG`, and canonical allergens conservatively (missing metadata fails closed) on cart add, cart update, order preview, and order placement.
6. **Checkout integrity:** One-time SHA-256-hashed CSPRNG confirmation IDs, snapshot equality (`ORDER_CART_CHANGED`, `ORDER_PRICE_CHANGED`, `ORDER_ADDRESS_CHANGED`), row-locked atomic consumption, `UNIQUE(confirmation_id)`, and explicit high-value approval strictly above `₹2,000.00`.
7. **Output filtering:** `ResponseValidator` enforces `GENIE_MAX_TOOL_OUTPUT_BYTES`, rejects malformed payloads, and `SensitiveDataFilter` redacts JWTs, Bearer tokens, Gemini API keys (`AIza...`), `mysql://` DSNs, and `$argon2` hashes (preserving only the caller's own `confirmationId` on `preview_order`).
8. **Production fail-safe:** `NODE_ENV=production` **forces** `promptInjectionDetection = true`, `strictFoodSafety = true`, and `cookie.secure = true` regardless of env toggles.

---

## Known Limitations

- **Prompt injection cannot be eliminated 100% at the LLM layer.** A determined adversary may still cause the model to emit misleading prose. Our layered architecture bounds the blast radius so malicious text **cannot** access secrets, switch users, bypass diet/allergen checks, modify prices, approve >₹2,000 orders, or place/cancel orders without backend authorization.
- **No external malware/NLP classifier:** `InjectionDetector` uses curated high-signal regexes for observability and confirmation gating — not as the sole defense.
- **Live Gemini red-team run pending `GEMINI_API_KEY`:** All deterministic red-team tests and live MySQL + MCP security tests execute cleanly in CI; run live LLM red-team prompts once `GEMINI_API_KEY` is added to `.env`.
