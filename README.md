# Twiggy Genie — Phase 1

**Twiggy Genie** is an AI-powered food ordering platform that exposes restaurant discovery, menus, carts, and orders through the Model Context Protocol (MCP).

> **Current Phase:** Phase 7 — Advanced AI Safety, Prompt-Injection Defense, Dietary/Allergen Guardrails, Output Filtering & Red-Team Security Suite (built on top of Phases 1–6).
> See [docs/SECURITY.md](docs/SECURITY.md), [docs/MCP.md](docs/MCP.md), and [docs/AGENT.md](docs/AGENT.md).

---

## Tech Stack

- **Database:** MySQL 8.4 LTS (InnoDB, `utf8mb4` / `utf8mb4_unicode_ci`)
- **ORM:** Prisma ORM v6 (with managed SQL migrations)
- **Language:** TypeScript (strict mode, ESM / NodeNext)
- **Runtime:** Node.js >= 20
- **Validation:** Zod
- **Testing:** Vitest (unit + MySQL integration)
- **Monorepo:** Turborepo + pnpm workspaces
- **Linting:** ESLint 9 flat config + `typescript-eslint`

---

## Repository Structure

```text
.
├── datasets/
│   ├── original/                  # Preserved byte-for-byte source files + SHA-256 manifest
│   │   ├── restaurants.json
│   │   ├── restaurants.csv
│   │   ├── dishes.json
│   │   ├── dishes.csv
│   │   ├── intents.json
│   │   ├── README.md
│   │   └── checksums.sha256
│   ├── processed/                 # Deterministic normalized outputs + report
│   │   ├── restaurants.normalized.json
│   │   ├── dishes.normalized.json
│   │   ├── intents.normalized.json
│   │   └── ingestion-report.json
│   └── evaluation/
│       └── intents.json           # Byte-identical evaluation intent set
├── docker/
│   └── mysql/init/01-init.sql     # Sets utf8mb4 and provisions twiggy_genie_test
├── docs/
│   ├── DATABASE.md                # Relational schema, indexes, migrations, EXPLAIN guide
│   └── DATASET.md                 # Dataset schema, anomalies, checksums & security note
├── packages/
│   └── database/                  # @twiggy-genie/database shared package
│       ├── prisma/
│       │   ├── schema.prisma
│       │   └── migrations/
│       │       ├── migration_lock.toml
│       │       └── 20261224000000_init/migration.sql
│       ├── src/
│       │   ├── client.ts          # PrismaClient singleton & factory
│       │   ├── env.ts             # Root .env loader & path helpers
│       │   ├── health.ts          # Database health check utility
│       │   ├── ingestion/         # Parsing, normalization, validation, consistency & seeding
│       │   └── scripts/           # CLI scripts (init, seed, health, explain, process, compare)
│       └── tests/
│           ├── unit/              # Pure unit & dataset-processing tests
│           └── integration/       # Real MySQL integration tests
├── docker-compose.yml             # MySQL 8.4 LTS with named volume & health check
├── .env.example                   # Environment template (never commit .env)
├── eslint.config.mjs
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── turbo.json
```

---

## Quick Start

1. **Install dependencies:**

   ```bash
   pnpm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env` and replace placeholder passwords:

   ```bash
   cp .env.example .env
   ```

   Required variables:
   - `DATABASE_URL="mysql://twiggy_user:YOUR_PASSWORD@localhost:3306/twiggy_genie"`
   - `TEST_DATABASE_URL="mysql://twiggy_user:YOUR_PASSWORD@localhost:3306/twiggy_genie_test"`
   - `MYSQL_ROOT_PASSWORD`, `MYSQL_USER`, `MYSQL_PASSWORD` (for Docker Compose)

3. **Start MySQL 8.4 LTS:**

   ```bash
   docker compose up -d mysql
   ```

4. **Generate Prisma Client & apply migrations:**

   ```bash
   pnpm db:generate
   pnpm db:migrate:deploy
   ```

   *(During active schema development, use `pnpm db:migrate` to create and apply new migrations.)*

5. **Seed the database (idempotent, transactional):**

   ```bash
   pnpm db:seed
   ```

   Optional flags:
   - `pnpm db:seed -- --strict-checksum` — abort if a prior successful import for the same `DATASET_VERSION` used a different file checksum.
   - `pnpm db:seed -- --skip-artifacts` — seed without rewriting `datasets/processed/`.

6. **Verify health & query plans:**

   ```bash
   pnpm db:health
   pnpm db:explain
   ```

---

## Useful Commands

| Command | Description |
| --- | --- |
| `pnpm install` | Install monorepo dependencies |
| `pnpm db:init` | Verify `.env`, MySQL connectivity, and readiness |
| `pnpm db:generate` | Generate Prisma Client from `schema.prisma` |
| `pnpm db:migrate` | Run `prisma migrate dev` |
| `pnpm db:migrate:deploy` | Apply committed migrations (`prisma migrate deploy`) |
| `pnpm db:seed` | Run idempotent transactional dataset seeding |
| `pnpm db:health` | Inspect MySQL version, tables, migrations & counts |
| `pnpm db:explain` | Run `EXPLAIN` on representative discovery & menu queries |
| `pnpm dataset:process` | Regenerate `datasets/processed/*` & ingestion report |
| `pnpm dataset:compare` | Independently compare JSON vs CSV source files |
| `pnpm test` | Run unit and integration tests |
| `pnpm test:unit` | Run unit tests only |
| `pnpm test:integration` | Run MySQL integration tests (requires `TEST_DATABASE_URL`) |
| `pnpm build` | Build workspace packages via Turborepo |
| `pnpm typecheck` | Run strict TypeScript type checking |
| `pnpm lint` | Run ESLint across the repository |

---

## Documentation

- [docs/DATASET.md](docs/DATASET.md) — Dataset origin, schema analysis, anomalies, checksum manifest, JSON/CSV parity, and prompt-injection security guidance.
- [docs/DATABASE.md](docs/DATABASE.md) — MySQL 8.4 architecture, table definitions, indexing strategy, migration policy, and re-import policy.
