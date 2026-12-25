# Twiggy Genie — Load Testing Guide

Uses `scripts/load-test.mjs` (pure Node.js `fetch`, zero external binaries). Target **only** authorized local/staging environments.

```powershell
# Start API
pnpm start:api

# Run default smoke/normal load test
node scripts/load-test.mjs --base http://localhost:3001 --concurrency 10 --requests 40

# Higher concurrency test
node scripts/load-test.mjs --base http://localhost:3001 --concurrency 25 --requests 100
```

Outputs per-scenario RPS, error rate, timeouts, avg/p50/p95/p99 latency, server RSS/heap memory, and HTTP `429` count.
