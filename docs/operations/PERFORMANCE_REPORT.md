# Twiggy Genie — Performance Report (Measured Phase 12 Baseline)

## 1. MySQL 8.0.46 `EXPLAIN` Query Plans (`pnpm db:explain`)
| Query | Access Type | Index Used | Estimated Rows | Extra |
| --- | --- | --- | ---: | --- |
| Open restaurants in Bengaluru ordered by rating | `ref` | `idx_restaurants_city_open_rating` | `18` | `Backward index scan` |
| Veg dishes for `R001` under price `350` | `range` | `idx_dishes_restaurant_veg_price` | `22` | `Using index condition` |
| Jain-friendly dishes with `spice_level <= 2` | `index` | `idx_dishes_rating` | `97` | `Using where; Backward index scan` |
| Restaurants by cuisine | `ref` | `idx_restaurants_cuisine` | `18` | `null` |

## 2. Live Load-Test Baseline (`scripts/load-test.mjs`, `concurrency=10`, `requests=40`)
Environment: Local Node `v26.15.0`, Fastify 5, MySQL Server `8.0.46` (`127.0.0.1:3306`).

| Scenario | RPS | Error Rate | Avg | p50 | p95 | p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `A_restaurant_discovery` (`GET /api/restaurants`) | **370.44** | **0%** | 17.86 ms | 9.23 ms | 44.90 ms | 72.73 ms |
| `B_menu_browsing` (`GET /api/restaurants/R001/menu`) | **481.48** | **0%** | 19.69 ms | 17.94 ms | 28.64 ms | 29.31 ms |
| `C_mcp_unauthenticated_rejection` (`POST /mcp` → `401`) | **1,246.44** | **0%** | 6.72 ms | 5.93 ms | 10.27 ms | 10.70 ms |

Server memory post-run: **RSS `140.55 MB`**, **Heap Used `46.14 MB` / `77.18 MB`**.

## 3. Recommended Production Targets
- Catalog read p95: `< 100 ms` (current: `28.6–44.9 ms`)
- Auth rejection p95: `< 25 ms` (current: `10.27 ms`)
- Non-AI API error rate: `< 0.5%` (current: `0%`)
