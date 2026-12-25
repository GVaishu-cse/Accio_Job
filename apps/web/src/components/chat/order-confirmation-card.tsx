import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import { formatInr, ORDER_STATUS_META } from "@/lib/formatters";
import type { ChatOrderPlacedSummary, ChatTurnMessage } from "@/types/chat";

export function OrderConfirmationCard({ order }: { order: ChatOrderPlacedSummary }) {
  const orderId = order.id ?? order.orderId;
  const total = order.pricing?.total ?? order.finalAmount ?? "0.00";
  const statusMeta = ORDER_STATUS_META[order.status] ?? {
    label: order.status,
    tone: "info" as const,
  };

  return (
    <div className="mt-3 rounded-xl border border-success/35 bg-success-soft/55 p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-foreground">
              {order.orderNumber}
            </span>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>
          <p className="mt-1 font-display text-base font-medium text-foreground">
            Order confirmed at {order.restaurant.name}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-price">
            Total charged: <strong>{formatInr(total)}</strong>
            {order.estimatedDeliveryMinutes
              ? ` · Simulated ETA ${order.estimatedDeliveryMinutes} mins`
              : ""}
          </p>
          {orderId ? (
            <Link
              href={`/orders/${encodeURIComponent(orderId)}`}
              className={buttonVariants({
                variant: "primary",
                size: "sm",
                className: "mt-3",
              })}
            >
              Track order
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function OrderTrackingCard({
  tracking,
}: {
  tracking: NonNullable<ChatTurnMessage["orderTracking"]>;
}) {
  const orderId = tracking.orderId;
  return (
    <div className="mt-3 rounded-lg border border-border-strong bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-bold text-primary">
          <Package className="h-4 w-4" aria-hidden="true" />
          {tracking.orderNumber ?? "Order update"}
        </span>
        {tracking.status ? <Badge tone="info">{tracking.status}</Badge> : null}
      </div>
      {tracking.estimatedDeliveryMinutes ? (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Simulated ETA: <strong>{tracking.estimatedDeliveryMinutes} mins</strong>
        </p>
      ) : null}
      {orderId ? (
        <Link
          href={`/orders/${encodeURIComponent(orderId)}`}
          className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          View full tracking timeline
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}
