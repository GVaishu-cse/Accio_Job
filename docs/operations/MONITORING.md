# Twiggy Genie — Observability & Monitoring

## Endpoints
- **`GET /health`** — lightweight liveness probe (`status`, `service`, `mcpActiveSessions`).
- **`GET /health/ready`** & **`GET /api/health`** — MySQL readiness check confirming schema/migrations/counts.
- **`GET /metrics`** — operational JSON snapshot (uptime, total requests, `4xx`/`5xx`/`429` counts, avg/p50/p95/p99 latency over bounded 500-sample ring buffer, RSS/heap MB, per-route counts). Exposes zero secrets or PII.

## Correlation & Structured Logging
- `observabilityPlugin` echoes `X-Request-Id` and `X-Correlation-Id` on every response.
- Fastify Pino JSON logger redacts `authorization`, `cookie`, `set-cookie`, `password`, `refreshToken`, and `confirmationId`.
- Security events (`security_event`), orders (`order_audit`), cart (`cart_audit`), and MCP calls (`mcp_audit`) emit structured JSON entries ready for shipping to Loki, Datadog, or CloudWatch.
