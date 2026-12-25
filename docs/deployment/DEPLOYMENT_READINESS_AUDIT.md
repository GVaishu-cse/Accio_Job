# Twiggy Genie — Phase 13 Deployment Readiness Audit (Stage A)

> **Status:** Audit complete. **Blocked before Stage B** pending GitHub repository connection, Supabase project/plugin setup, and approval for the MySQL → PostgreSQL Prisma migration.

---

## 1. Current Architecture Summary
- **Monorepo:** `pnpm@12.30.1` + Turborepo (`apps/web`, `apps/api`, `packages/database`, `packages/evaluation`).
- **Frontend (`apps/web`):** Next.js `15.5.31` App Router, React `19.1.0`, Tailwind CSS `4.1.7`, Framer Motion `12.15.0`. Builds cleanly (`15/15` routes, `102 kB` shared First Load JS).
- **Backend (`apps/api`):** Fastify 5, TypeScript, Prisma `6.19.3`, `@modelcontextprotocol/sdk@1.32.3`, Vercel AI SDK (`ai@7.1.20` + `@ai-sdk/google@4.0.149`, `gemini-3.5-flash-lite`).
- **Database (`packages/database`):** Local **MySQL Server 8.0.46** (`23/23` tables, `7/7` migrations applied, `120` restaurants, `3,000` dishes, `40` evaluation intents).

## 2. Live Platform Account Check
- **Vercel (`vercel-plugin_vercel`):** Connected and authenticated.
  - Team: **`venu's projects`** (`slug: venus-projects-cb862cd4`, `id: team_UaYjItZ9yFV8W0SsH0bzaruv`)
  - Plan: **`hobby`** (Fluid Compute Node.js: `300s` max duration, `250 MB` bundle, `4.5 MB` body limit, single region, `2 GB / 1 vCPU` fixed).
  - Existing projects: **`0`**.
- **Local CLIs:** Neither `vercel` nor `supabase` CLI is installed on this host.
- **Supabase plugin:** Not installed (available in Marketplace as `antigravity-plugins-partners/plugin/supabase`).
- **Git repository:** `c:\Users\venu\Projects\AccioJob` is currently **not** a Git repository (no `.git` directory, no GitHub remote).

## 3. Deployment Blockers (Must Resolve Before Destructive Changes)
| # | Blocker | Severity | Required Action |
| --- | --- | --- | --- |
| B1 | No Git / GitHub repository initialized | **BLOCKER** | Initialize Git, push repo to GitHub (excluding `.env`, dumps, `node_modules`), and confirm repo URL for connecting both Vercel projects. |
| B2 | No Supabase PostgreSQL project connected | **BLOCKER** | Install the official Supabase plugin (or create a Supabase project and provide pooled `DATABASE_URL` + direct `DIRECT_URL`). |
| B3 | MySQL → PostgreSQL Prisma migration required | **BLOCKER** | Create PostgreSQL-compatible Prisma schema & initial migration, update raw SQL `FOR UPDATE` / health checks (`@@character_set_database` → `current_database()`), and import `120` restaurants + `3,000` dishes + `40` intents without touching local MySQL. |
| B4 | Stateful in-memory MCP sessions (`McpSessionManager`) | **HIGH** | Refactor `/mcp` to stateless Streamable HTTP (`sessionIdGenerator: undefined`) so Vercel Function invocations work reliably across instances. |
| B5 | In-process `setInterval` delivery simulator | **HIGH** | Replace permanent timer with a `CRON_SECRET`-protected `POST /api/internal/simulator/tick` endpoint triggered by Vercel Cron / Schedules (keep DB scheduling columns intact). |
| B6 | Fastify Vercel entrypoint | **HIGH** | Add a stateless Vercel Node.js entrypoint exporting the Fastify handler instead of `app.listen()`, reusing the Prisma singleton. |
| B7 | In-memory `OrderEventBus` & rate limiting | **MEDIUM** | Document single-instance caveat on Vercel serverless; rely on existing authenticated polling fallback on `/orders/[id]` and consider Vercel Firewall WAF / Upstash Redis for shared limits later. |
| B8 | `GEMINI_API_KEY` rotation | **MEDIUM** | Rotate the API key previously pasted in chat and set the fresh key only in Vercel server-side environment variables. |

## 4. Environment Variable Inventory (Placeholders Only)
- **Backend Vercel Project (`apps/api`):**
  - `DATABASE_URL` (Supabase Transaction Pooler URL with `pgbouncer=true&sslmode=require`)
  - `DIRECT_URL` (Supabase Direct connection URL for Prisma migrations)
  - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (new cryptographically random 48-byte secrets)
  - `JWT_ISSUER="twiggy-genie"`, `JWT_AUDIENCE="twiggy-genie-api"`
  - `GEMINI_API_KEY` (rotated key), `GEMINI_MODEL="gemini-3.5-flash-lite"`
  - `CORS_ALLOWED_ORIGINS` (exact production frontend Vercel URL — never `*`)
  - `COOKIE_SECURE="true"`, `COOKIE_SAME_SITE="none"` (required for cross-origin Vercel frontend ↔ backend cookies; verify exact domain alignment)
  - `ENABLE_SWAGGER="false"` (mitigates `@fastify/static` advisory in production)
  - `MCP_SERVER_URL` (`https://<backend>.vercel.app/mcp`)
  - `CRON_SECRET` (protects scheduled simulator endpoint)
  - `ORDER_SIMULATOR_ENABLED="false"` (disable in-process `setInterval` on Vercel; tick via Cron/Schedule)
- **Frontend Vercel Project (`apps/web`):**
  - `NEXT_PUBLIC_API_URL` (`https://<backend>.vercel.app`) — **zero secrets in frontend env**.

## 5. Next Steps (Awaiting User Approval)
Once blockers B1–B2 are resolved and you approve Stage B:
1. **Stage B — Database:** Migrate Prisma schema to PostgreSQL, keep local MySQL untouched, push schema to Supabase, seed & verify `120` restaurants / `3,000` dishes / `40` intents.
2. **Stage C — Backend:** Add Vercel Fastify entrypoint + `CRON_SECRET` simulator tick endpoint + stateless `/mcp` transport.
3. **Stage D–E — Deploy:** Create both Vercel projects via the Vercel plugin, set env vars, deploy backend then frontend.
4. **Stage F–H — Verify:** Configure Cron/Schedule, run live smoke tests across frontend, API, MCP (all 8 tools), Gemini streaming, and evaluation token endpoint.
