# Twiggy Genie — Incident Response Playbook

## 1. Credential / API Key Exposure
1. Immediately rotate the exposed credential (`GEMINI_API_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, or DB password) in the provider console.
2. Update `.env` / secret manager and restart API processes (rotating `JWT_ACCESS_SECRET` invalidates all active sessions immediately).
3. Inspect structured logs (`security_event`, `order_audit`, `mcp_audit`) for anomalous access patterns.

## 2. Suspected Prompt-Injection or Safety Bypass
1. Review `security_event` logs (`DIET_RESTRICTION_BLOCKED`, `ALLERGEN_RESTRICTION_BLOCKED`, `ORDER_CONFIRMATION_REJECTED`, `UNAUTHORIZED_TOOL_CALL`).
2. Confirm no unauthorized orders were created in `orders` / `order_status_history`.
3. Add a reproducing case to `packages/evaluation/src/fixtures/synthetic-cases.ts` and re-run `pnpm eval:compare`.

## 3. Database Outage or Corruption
1. Check `GET /health/ready` for MySQL connectivity.
2. Stop incoming writes if corruption is suspected.
3. Restore the latest verified dump following `docs/operations/BACKUP_AND_RECOVERY.md`.
