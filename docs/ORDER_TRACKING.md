# Twiggy Genie — Order Tracking, Delivery Simulator & Notifications

> **Important Notice:** Delivery progression and ETAs in Twiggy Genie are **simulated**. No real courier GPS tracking, third-party dispatch integration, or live traffic data is used.

## 1. Order Lifecycle
Strict state machine managed by `OrderLifecycleService` (`apps/api/src/modules/orders/services/order-lifecycle.service.ts`):

- Forward simulated path: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`
- Customer cancellation: `PLACED → CANCELLED` only
- Terminal states: `DELIVERED`, `CANCELLED` (no further transitions allowed)

Every transition is persisted in `order_status_history` inside a MySQL transaction.

## 2. Durable Delivery Simulator
`DeliverySimulatorService` polls MySQL for orders where `simulator_next_transition_at <= NOW()` and `status` is non-terminal:
- Uses compare-and-swap (`UPDATE ... WHERE id = ? AND status = expectedStatus`) so concurrent workers cannot double-advance the same order.
- Resumes cleanly after server restarts because scheduling lives in MySQL.
- Configurable via `.env`:
  - `ORDER_SIMULATOR_ENABLED` (`true`/`false`)
  - `ORDER_SIMULATOR_POLL_INTERVAL_MS`
  - `ORDER_SIMULATOR_ACCEPT_DELAY_SECONDS`
  - `ORDER_SIMULATOR_PREPARING_DELAY_SECONDS`
  - `ORDER_SIMULATOR_OUT_FOR_DELIVERY_DELAY_SECONDS`
  - `ORDER_SIMULATOR_DELIVERY_DELAY_SECONDS`
- Exposes `.tick(now)` for deterministic tests without real-time sleeps.

## 3. ETA Calculation
`estimateDeliveryEta` (`apps/api/src/modules/delivery/delivery-eta.service.ts`) combines maximum dish `prepMinutes` with Haversine straight-line distance × `DELIVERY_ROAD_FACTOR` ÷ `DELIVERY_AVG_SPEED_KMH`. Returns `null` when required coordinates are missing — never fabricates an ETA.

## 4. Real-Time Updates (SSE)
- Endpoint: `GET /api/orders/:orderId/events` (authenticated Bearer JWT; verifies ownership before hijacking stream; preserves `@fastify/cors` headers).
- Backed by user- and order-scoped `OrderEventBus` (`${userId}:${orderId}` subscription key).
- Sends initial `snapshot`, live `order_update` events, and `: keepalive` comments every 15s.
- Frontend hook `useOrderTracking` reconnects with exponential backoff, refetches on tab visibility restore, and exposes manual refresh fallback.

## 5. Persistent Notifications
- Table: `notifications` (`20261225030000_phase10_notifications`).
- Idempotent creation via unique `event_key` (`order:${orderId}:${status}`).
- Endpoints (all user-scoped):
  - `GET /api/notifications?page=1&limit=20` (returns `notifications` + `unreadCount`)
  - `PATCH /api/notifications/:notificationId/read`
  - `PATCH /api/notifications/read-all`
- Frontend `NotificationBell` renders live unread badge, dropdown list, mark-read, mark-all-read, and click-through to `/orders/[id]`.

## 6. API & MCP Integration
- `GET /api/orders/:orderId/track` returns backwards-compatible tracking fields plus `restaurant`, `items`, `pricing`, `deliveryAddress`, `estimatedDeliveryAt`, `isSimulated: true`, `canCancel`, `timeline`, and `cancellation`.
- MCP tool `track_order` delegates directly to `orderService.trackOrder` so Genie chat uses the exact same authoritative backend state.

## 7. Known Limitations
- `OrderEventBus` is in-process; horizontally scaled multi-node deployments would add a shared pub/sub broker (e.g., Redis) while keeping the same SSE contract.
- Notifications are in-app only; email/SMS/web-push providers are not configured.
- Delivery progress and ETAs are explicitly simulated.
