# Twiggy Genie — Security Audit Report (Phase 12)

## Summary of Audited Areas & Status
| Area | Status | Notes |
| --- | --- | --- |
| JWT Verification (`HS256`, `iss`, `aud`, `type`) | **Verified and already secure** | Tested `alg:none`, malformed, and wrong-secret tokens (`401`). |
| Refresh-Token Rotation & Reuse Detection | **Verified and already secure** | SHA-256 hashed in MySQL; family revocation on reuse. |
| Raw SQL Injection Audit | **Verified and already secure** | All 20 `$queryRaw`/`$executeRaw` calls use tagged-template parameterization. |
| SSE CORS Headers (`POST /api/chat`, `GET /api/orders/:id/events`) | **Verified and fixed** | Captured `@fastify/cors` headers before `reply.hijack()`. |
| `AQ.`-prefixed Google API Key Redaction | **Verified and fixed** | Added to both API `SensitiveDataFilter` and evaluation `redactor.ts`. |
| Wildcard CORS in Production | **Verified and already secure + defense-in-depth** | Rejected in both `loadAppConfig` and `securityPlugin`. |
| Security Headers (`X-Content-Type-Options`, `Referrer-Policy`, `HSTS`) | **Verified and fixed** | Added explicit `referrerPolicy: "no-referrer"` and prod `strictTransportSecurity`. |
| Rate Limiting Isolation (Shared NAT) | **Verified and fixed** | Added hashed Bearer-token `keyGenerator`, `Retry-After`, and `X-RateLimit-*` headers. |
| Dependency Vulnerabilities (`pnpm audit --prod`) | **Documented (0 critical, 4 high, 6 moderate)** | Transitive advisories listed below; none blindly major-bumped. |
| Live Gemini Prompt-Injection Red-Team | **Partially verified** | Deterministic 34-scenario suite passes; full 40-intent live burst hit Gemini 429 RPM quota. |

## `pnpm audit --prod` Findings (Actual Output)
- **Critical:** `0`
- **High:** `4`
  - `postcss` (`<=8.5.11`, via `apps/web > next > postcss`) — arbitrary file read / path traversal via attacker CSS sourceMappingURL (build-time; user CSS is not compiled dynamically).
  - `@fastify/static` (`<=10.1.0`, transitive via `@fastify/swagger-ui`) — route guard bypass / path traversal; mitigate in production by setting `ENABLE_SWAGGER="false"`.
  - `zod` (`<4.6.6`) — memory exhaustion on oversized constrained collections; mitigated partially via `bodyLimit: 1MB` and array `.max()` limits. Full fix requires coordinated Zod v4 migration.
- **Moderate:** `6` (`postcss`, `@fastify/static`, `minimatch`, `glob` build-time advisories).
