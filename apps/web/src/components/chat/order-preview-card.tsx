"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLiveCart } from "@/hooks/use-live-cart";
import { api, ApiError } from "@/lib/api-client";
import { formatInr, formatRelativeTimeLeft } from "@/lib/formatters";
import { useToast } from "@/providers/toast-provider";
import type { OrderPreview } from "@/types/api";
import type { ChatOrderPlacedSummary } from "@/types/chat";

export function OrderPreviewCard({
  preview,
  alreadyPlaced,
  onOrderPlaced,
  onRequestFreshPreview,
}: {
  preview: OrderPreview;
  alreadyPlaced: boolean;
  onOrderPlaced: (order: ChatOrderPlacedSummary) => void;
  onRequestFreshPreview: () => void;
}) {
  const { syncFromBackend } = useLiveCart();
  const { notify } = useToast();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [highValueApproved, setHighValueApproved] = useState(false);
  const [confirmedChecked, setConfirmedChecked] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isPlacing, setIsPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (alreadyPlaced) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [alreadyPlaced]);

  const isExpired = new Date(preview.expiresAt).getTime() <= nowMs;
  const canPlace =
    !alreadyPlaced &&
    !isExpired &&
    confirmedChecked &&
    (!preview.requiresHighValueApproval || highValueApproved);

  async function handleApproveHighValue() {
    setError(null);
    setIsApproving(true);
    try {
      await api.orders.approveHighValue(preview.confirmationId);
      setHighValueApproved(true);
      notify({
        tone: "success",
        title: "High-value approval recorded",
        description: "You can now confirm and place this order.",
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to record high-value approval.",
      );
    } finally {
      setIsApproving(false);
    }
  }

  async function handlePlaceOrder() {
    setError(null);
    setIsPlacing(true);
    try {
      const order = await api.orders.place(preview.confirmationId);
      onOrderPlaced({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        restaurant: order.restaurant,
        pricing: order.pricing,
        currency: order.pricing.currency,
        estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
        placedAt: order.placedAt,
      });
      await syncFromBackend();
      notify({
        tone: "success",
        title: `Order ${order.orderNumber} placed`,
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Order placement failed. Please generate a fresh preview.",
      );
    } finally {
      setIsPlacing(false);
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-border-strong bg-surface p-4 shadow-[var(--tg-shadow-xs)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-base font-medium text-foreground">
          Order preview · {preview.restaurant.name}
        </span>
        {alreadyPlaced ? (
          <Badge tone="success">Placed</Badge>
        ) : (
          <Badge tone={isExpired ? "error" : "info"}>
            <Clock className="h-3 w-3" aria-hidden="true" />
            {isExpired
              ? "Expired"
              : `Expires in ${formatRelativeTimeLeft(preview.expiresAt, nowMs)}`}
          </Badge>
        )}
      </div>

      <p className="mt-1 text-xs text-muted-foreground">
        Delivering to <strong>{preview.deliveryAddress.label}</strong>:{" "}
        {preview.deliveryAddress.addressLine1}, {preview.deliveryAddress.city}{" "}
        {preview.deliveryAddress.postalCode}
      </p>

      <ul className="mt-3 divide-y divide-border text-xs">
        {preview.items.map((item) => (
          <li key={item.dishId} className="flex justify-between py-1.5">
            <span className="text-foreground">
              {item.quantity} × {item.dishName}
            </span>
            <span className="font-semibold tabular-price">
              {formatInr(item.itemSubtotal)}
            </span>
          </li>
        ))}
      </ul>

      <dl className="mt-2.5 space-y-1 border-t border-border pt-2.5 text-xs">
        <div className="flex justify-between text-muted-foreground">
          <dt>Subtotal</dt>
          <dd className="tabular-price">{formatInr(preview.pricing.subtotal)}</dd>
        </div>
        <div className="flex justify-between text-muted-foreground">
          <dt>Fees & tax</dt>
          <dd className="tabular-price">
            {formatInr(preview.pricing.deliveryFee)} + {formatInr(preview.pricing.tax)}
          </dd>
        </div>
        <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-foreground">
          <dt>Final total ({preview.pricing.currency})</dt>
          <dd className="text-primary tabular-price">
            {formatInr(preview.pricing.total)}
          </dd>
        </div>
      </dl>

      {error ? (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-md border border-error/30 bg-error-soft px-3 py-2 text-xs text-error"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {!alreadyPlaced ? (
        <>
          {preview.requiresHighValueApproval ? (
            <div className="mt-3 rounded-lg border border-warning/40 bg-warning-soft p-3 text-xs text-warning">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">Additional approval required</p>
                  <p className="mt-0.5">
                    This total exceeds {formatInr(preview.highValueThreshold)}. Approve it
                    explicitly before placing the order.
                  </p>
                </div>
              </div>
              {highValueApproved ? (
                <p className="mt-2 inline-flex items-center gap-1 font-bold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  High-value approval recorded
                </p>
              ) : (
                <Button
                  type="button"
                  variant="accent"
                  size="sm"
                  disabled={isExpired}
                  isLoading={isApproving}
                  onClick={() => void handleApproveHighValue()}
                  className="mt-2.5 w-full"
                >
                  Approve high-value order ({formatInr(preview.pricing.total)})
                </Button>
              )}
            </div>
          ) : null}

          <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-md border border-border bg-surface-muted/60 p-2.5 text-xs text-foreground">
            <input
              type="checkbox"
              checked={confirmedChecked}
              disabled={isExpired}
              onChange={(e) => setConfirmedChecked(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-primary"
            />
            <span>
              I confirm placing this order for{" "}
              <strong className="tabular-price">{formatInr(preview.pricing.total)}</strong>.
            </span>
          </label>

          <div className="mt-3 flex flex-wrap gap-2">
            {isExpired ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRequestFreshPreview}
                className="w-full"
              >
                Preview expired — regenerate preview
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!canPlace}
                isLoading={isPlacing}
                onClick={() => void handlePlaceOrder()}
                className="w-full"
              >
                Confirm & place order · {formatInr(preview.pricing.total)}
              </Button>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
