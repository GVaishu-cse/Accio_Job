# Twiggy Genie Database Architecture

## Overview

- **Engine:** MySQL 8.4 LTS with **InnoDB** storage engine
- **Character set / collation:** `utf8mb4` / `utf8mb4_unicode_ci`
- **Database name:** `twiggy_genie` (integration test DB: `twiggy_genie_test`)
- **ORM:** Prisma ORM v6 with versioned SQL migrations (`packages/database/prisma/migrations/`)
- **Strict SQL mode:** `STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION`

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    restaurants ||--o{ dishes : "offers (FK restaurant_id)"

    restaurants {
        VARCHAR_10 id PK "R001-R120"
        VARCHAR_255 name
        VARCHAR_100 city "Indexed"
        VARCHAR_150 cuisine "Indexed"
        TEXT description "Untrusted data (may contain prompt injections)"
        DECIMAL_10_7 latitude "CHECK -90..90"
        DECIMAL_10_7 longitude "CHECK -180..180"
        DECIMAL_3_2 rating "Indexed, CHECK 0..5"
        JSON open_hours "raw, open, close, closes_next_day"
        BOOLEAN is_open "Indexed"
        TINYINT price_band "CHECK 1..4"
        DATETIME created_at
        DATETIME updated_at
    }

    dishes {
        VARCHAR_10 id PK "D0001-D3000"
        VARCHAR_10 restaurant_id FK "Indexed -> restaurants.id"
        VARCHAR_255 name
        ENUM veg_type "veg|egg|nonveg (Indexed)"
        BOOLEAN jain_friendly "Indexed"
        TINYINT spice_level "Indexed, CHECK 0..5"
        JSON allergens "Normalized lowercase array"
        DECIMAL_10_2 price "Indexed, CHECK >= 0"
        INT prep_minutes "CHECK > 0"
        DECIMAL_3_2 rating "Indexed, CHECK 0..5"
        DATETIME created_at
        DATETIME updated_at
    }

    evaluation_intents {
        INT id PK "1-40"
        JSON profile "diet, allergens, city, optional budget"
        TEXT request_text "Exact user prompt"
        JSON expected_outcome "Full expect contract"
        DATETIME created_at
        DATETIME updated_at
    }

    dataset_imports {
        BIGINT id PK "AUTO_INCREMENT"
        VARCHAR_50 dataset_version
        VARCHAR_255 source_filename
        VARCHAR_50 record_type
        INT total_records
        INT successful_records
        INT failed_records
        VARCHAR_30 status "SUCCESS|FAILED"
        VARCHAR_128 checksum "SHA-256"
        DATETIME started_at
        DATETIME completed_at
        JSON error_report
    }
```

---

## Design Decisions

1. **Exact monetary precision (`DECIMAL(10,2)`):** Dish prices never use `FLOAT` or `DOUBLE`. Coordinates use `DECIMAL(10,7)` and ratings use `DECIMAL(3,2)`.
2. **Original source IDs preserved:** `restaurants.id` (`R001`–`R120`), `dishes.id` (`D0001`–`D3000`), and `evaluation_intents.id` (`1`–`40`) are preserved verbatim without auto-generation or random UUIDs.
3. **Referential integrity:** `dishes.restaurant_id` enforces `FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE RESTRICT ON UPDATE CASCADE`.
4. **Database-level CHECK constraints:** Enforce valid ranges for `latitude`, `longitude`, `rating`, `price_band` (`1`–`4`), `spice_level` (`0`–`5`), `price` (`>= 0`), `prep_minutes` (`> 0`), and `dataset_imports` counters (`>= 0`).
5. **Managed migrations only:** `prisma db push` is not used as a replacement for migrations. All schema changes flow through `prisma/migrations/`.

---

## Indexing Strategy

| Table | Index | Columns | Purpose |
| --- | --- | --- | --- |
| `restaurants` | `idx_restaurants_city` | `(city)` | City filtering |
| `restaurants` | `idx_restaurants_is_open` | `(is_open)` | Open-only filtering |
| `restaurants` | `idx_restaurants_rating` | `(rating)` | Rating sort / threshold |
| `restaurants` | `idx_restaurants_cuisine` | `(cuisine)` | Cuisine filtering |
| `restaurants` | `idx_restaurants_city_open_rating` | `(city, is_open, rating)` | Primary discovery query (filter open by city, sort by rating) |
| `dishes` | `idx_dishes_restaurant_id` | `(restaurant_id)` | Menu lookup & FK join |
| `dishes` | `idx_dishes_veg_type` | `(veg_type)` | Dietary filter |
| `dishes` | `idx_dishes_jain_friendly` | `(jain_friendly)` | Jain diet filter |
| `dishes` | `idx_dishes_spice_level` | `(spice_level)` | Spice preference filter |
| `dishes` | `idx_dishes_price` | `(price)` | Budget filter / sort |
| `dishes` | `idx_dishes_rating` | `(rating)` | Top-rated dish sort |
| `dishes` | `idx_dishes_restaurant_veg_price` | `(restaurant_id, veg_type, price)` | Filtered menu queries per restaurant |
| `dataset_imports` | `idx_dataset_imports_version_type_status` | `(dataset_version, record_type, status)` | Latest successful import lookup |
| `dataset_imports` | `idx_dataset_imports_checksum` | `(checksum)` | Checksum drift detection |

Inspect actual query plans against your MySQL instance with:

```bash
pnpm db:explain
```

---

## Seeding, Rollback & Re-Import Policy

`pnpm db:seed` executes inside `packages/database/src/ingestion/seed-database.ts`:

1. Verifies MySQL connectivity and confirms `_prisma_migrations` has completed migrations.
2. Runs full parsing, Zod validation, duplicate detection, FK relationship checks, and JSON/CSV consistency checks **before touching the database**.
3. Writes reproducible artifacts to `datasets/processed/` (unless `--skip-artifacts` is passed).
4. Upserts restaurants (batch 60), dishes (batch 250), evaluation intents (batch 40), and `SUCCESS` `dataset_imports` audit rows inside a **single database transaction** (`maxWait: 15s`, `timeout: 120s`).
5. On any critical failure, rolls back the entire transaction and records a `FAILED` audit row in `dataset_imports` with detailed error context.

### Intentional Re-Imports & Source Changes

- **Default mode (`pnpm db:seed`):** Idempotent upsert keyed by original source IDs. Re-running never creates duplicate records.
- **Strict mode (`pnpm db:seed -- --strict-checksum`):** Aborts if a prior `SUCCESS` import for the same `DATASET_VERSION` and `record_type` recorded a different SHA-256 checksum. Bump `DATASET_VERSION` in `.env` when intentionally importing a new dataset version.

---

```text
Phase 1 tables: restaurants, dishes, evaluation_intents, dataset_imports
Phase 2 tables: users, user_profiles, addresses, refresh_tokens
Phase 3 tables: carts, cart_items
Phase 4 tables: order_confirmations, orders, order_items, order_status_history, order_cancellations
Phase 6 tables: conversations, conversation_messages, agent_usage_records
```

## Phase 6 Conversation & AI Usage Tables

| Table | Purpose | Key Constraints & Indexes |
| --- | --- | --- |
| `conversations` | Persistent user-scoped chat sessions & structured context | FK `user_id ON DELETE CASCADE`, index `(user_id, updated_at)`; `context_state JSON` never holds secrets/tokens/raw confirmationIds |
| `conversation_messages` | `USER`, `ASSISTANT`, `TOOL` messages with redacted metadata | FK `conversation_id ON DELETE CASCADE`, index `(conversation_id, created_at)` |
| `agent_usage_records` | Gemini model latency, tool-call counts, optional token/cost tracking | Nullable tokens/cost (never invented), `CHECK (duration_ms >= 0 AND tool_call_count >= 0)`, FK `conversation_id ON DELETE SET NULL` |

## Phase 4 Order & Confirmation Tables

| Table | Purpose | Key Constraints & Indexes |
| --- | --- | --- |
| `order_confirmations` | Short-lived, single-use confirmation snapshots | `UNIQUE(confirmation_id_hash)` (SHA-256), bound to `user_id`, `cart_id`, `delivery_address_id`, tracks `requires_high_value_approval`, `high_value_approved_at`, `expires_at`, `consumed_at`, `revoked_at` |
| `orders` | Placed orders & lifecycle timestamps | `UNIQUE(order_number)`, `UNIQUE(confirmation_id)` (1-to-1 with confirmation!), `delivery_address_snapshot JSON`, `DECIMAL(10,2)` amounts (`CHECK >= 0`), index `(status, simulator_next_transition_at)` for durable polling simulator |
| `order_items` | Immutable line-item snapshots | `dish_name_snapshot`, `unit_price_snapshot DECIMAL(10,2)`, `item_subtotal DECIMAL(10,2)`, `CHECK (quantity > 0)` |
| `order_status_history` | Append-only audit trail of state transitions | FK `order_id ON DELETE CASCADE`, index `(order_id, created_at)` |
| `order_cancellations` | Customer cancellation record & reason | `UNIQUE(order_id)`, FK `user_id` |

## Phase 3 Cart Engine Tables

| Table | Purpose | Key Constraints & Indexes |
| --- | --- | --- |
| `carts` | Persistent user-scoped active & historical carts (single restaurant per cart) | `UNIQUE(active_user_id)` + `CHECK` ensuring at most ONE `ACTIVE` cart per user in MySQL; FKs to `users(id)` (`CASCADE`) and `restaurants(id)` (`RESTRICT`); indexes on `user_id`, `status`, `restaurant_id`, `(user_id, status)` |
| `cart_items` | Individual line items with server-trusted `DECIMAL(10,2)` prices | `UNIQUE(cart_id, dish_id)`, `CHECK (quantity > 0)`, `CHECK (unit_price >= 0)`; FKs to `carts(id)` (`CASCADE`) and `dishes(id)` (`RESTRICT`); indexes on `cart_id`, `dish_id` |

## Phase 2 Auth & User Management Tables

| Table | Purpose | Key Constraints & Indexes |
| --- | --- | --- |
| `users` | Normal & isolated evaluation accounts | `UNIQUE(email)`, `ENUM('USER','ADMIN')`, `is_active`, `is_evaluation_user` indexed |
| `user_profiles` | Structured diet, allergens, city, budget, spice preference | `UNIQUE(user_id)` FK `ON DELETE CASCADE`, `CHECK (budget IS NULL OR budget > 0)`, `CHECK (spice_preference BETWEEN 0 AND 5)` |
| `addresses` | Multiple user-scoped delivery addresses | FK `user_id ON DELETE CASCADE`, index `(user_id, is_default)`, coord `CHECK` constraints, transactional single-default invariant with `SELECT ... FOR UPDATE` on `users` |
| `refresh_tokens` | Revocable hashed refresh-token sessions | `UNIQUE(token_hash)` (SHA-256), FK `user_id ON DELETE CASCADE`, atomic rotation with reuse detection & family revocation |

## Local Setup & Verification

```bash
cp .env.example .env            # Fill in real local credentials
docker compose up -d mysql      # Start MySQL 8.4 LTS
pnpm db:generate                # Generate Prisma Client
pnpm db:migrate:deploy          # Apply initial migration
pnpm db:seed                    # Seed 120 restaurants, 3,000 dishes, 40 intents
pnpm db:health                  # Verify tables, migrations & counts
pnpm db:explain                 # Inspect EXPLAIN plans
pnpm test:integration           # Run integration tests against TEST_DATABASE_URL
```
