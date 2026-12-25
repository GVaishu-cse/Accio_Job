"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Package } from "lucide-react";
import { ProtectedRoute } from "@/components/feedback/protected-route";
import { EmptyState, ErrorState, Skeleton } from "@/components/feedback/states";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useOrders } from "@/hooks/use-orders";
import { formatDateTime, formatInr, ORDER_STATUS_META } from "@/lib/formatters";
import type { Order, OrderStatus } from "@/types/api";

function OrderRowCard({ order }: { order: Order }) {
  const metaStatus = ORDER_STATUS_META[order.status];
  const itemSummary = order.items
    .slice(0, 3)
    .map((i) => `${i.quantity}× ${i.dishName}`)
    .join(", ");
  const moreCount = Math.max(0, order.items.length - 3);

  return (
    <Link
      href={`/orders/${encodeURIComponent(order.id)}`}
      className="group flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-5 transition hover:border-border-strong hover:shadow-[var(--tg-shadow-sm)] sm:flex-row sm:items-center"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-xs font-semibold text-foreground">
            {order.orderNumber}
          </span>
          <Badge tone={metaStatus.tone}>{metaStatus.label}</Badge>
        </div>
        <h3 className="mt-2 font-display text-xl font-medium text-foreground group-hover:text-primary">
          {order.restaurant.name}
        </h3>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {itemSummary}
          {moreCount > 0 ? ` +${moreCount} more` : ""}
        </p>
        <p className="mt-1 text-[11px] text-subtle-foreground">
          {formatDateTime(order.placedAt)} · {order.restaurant.city}
        </p>
      </div>

      <div className="flex items-center justify-between gap-5 sm:justify-end">
        <span className="text-lg font-bold text-primary tabular-price">
          {formatInr(order.pricing.total)}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground transition group-hover:translate-x-0.5 group-hover:text-primary">
          Track order
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

function OrdersContent() {
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [page, setPage] = useState(1);

  const { orders, meta, isLoading, error, refetch } = useOrders({
    status: status || undefined,
    page,
    limit: 20,
  });

  const activeOrders = orders.filter(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED",
  );
  const previousOrders = orders.filter((o) => o.status === "DELIVERED");
  const cancelledOrders = orders.filter((o) => o.status === "CANCELLED");

  return (
    <div className="mx-auto max-w-[var(--tg-container-max)] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Orders
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium text-foreground sm:text-4xl">
            Order history & tracking
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Open any order for live SSE status updates, simulated progress, and pricing
            snapshots.
          </p>
        </div>

        <div className="w-full sm:w-52">
          <Select
            aria-label="Filter orders by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as OrderStatus | "");
              setPage(1);
            }}
            className="h-10"
          >
            <option value="">All statuses</option>
            <option value="PLACED">Placed</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="PREPARING">Preparing</option>
            <option value="OUT_FOR_DELIVERY">Out for delivery</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
        </div>
      </div>

      <div className="mt-8 space-y-10">
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void refetch()} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<Package className="h-5 w-5" aria-hidden="true" />}
            title="No orders yet"
            description="When you confirm and place an order, it will appear here with live tracking and history."
            action={
              <Link href="/discover" className={buttonVariants({ variant: "primary", size: "md" })}>
                Explore restaurants
              </Link>
            }
          />
        ) : (
          <>
            {activeOrders.length > 0 ? (
              <section>
                <h2 className="mb-3 font-display text-xl font-medium text-foreground">
                  Active orders ({activeOrders.length})
                </h2>
                <div className="space-y-3">
                  {activeOrders.map((order) => (
                    <OrderRowCard key={order.id} order={order} />
                  ))}
                </div>
              </section>
            ) : null}

            {previousOrders.length > 0 ? (
              <section>
                <h2 className="mb-3 font-display text-xl font-medium text-foreground">
                  Previous orders ({previousOrders.length})
                </h2>
                <div className="space-y-3">
                  {previousOrders.map((order) => (
                    <OrderRowCard key={order.id} order={order} />
                  ))}
                </div>
              </section>
            ) : null}

            {cancelledOrders.length > 0 ? (
              <section>
                <h2 className="mb-3 font-display text-xl font-medium text-foreground">
                  Cancelled orders ({cancelledOrders.length})
                </h2>
                <div className="space-y-3">
                  {cancelledOrders.map((order) => (
                    <OrderRowCard key={order.id} order={order} />
                  ))}
                </div>
              </section>
            ) : null}

            {meta && meta.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-border pt-5">
                <p className="text-xs text-muted-foreground">
                  Page {meta.page} of {meta.totalPages}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!meta.hasPrevPage}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!meta.hasNextPage}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <ProtectedRoute>
      <OrdersContent />
    </ProtectedRoute>
  );
}
