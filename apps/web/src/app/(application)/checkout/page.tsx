"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { motion } from "framer-motion";
import { ProtectedRoute } from "@/components/feedback/protected-route";
import { EmptyState, Skeleton } from "@/components/feedback/states";
import { AddressFormDialog } from "@/components/profile/address-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldLabel, Textarea } from "@/components/ui/input";
import { useAddresses } from "@/hooks/use-addresses";
import { useCart } from "@/hooks/use-cart";
import { api, ApiError } from "@/lib/api-client";
import { formatInr, formatRelativeTimeLeft } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import type { Order, OrderPreview } from "@/types/api";

function CheckoutContent() {
  const { cart, refreshCart, isLoading: cartLoading } = useCart();
  const { addresses, isLoading: addrLoading, createAddress } = useAddresses();
  const { notify } = useToast();

  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  // Raw confirmationId lives strictly in React component state (never localStorage).
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueApproved, setHighValueApproved] = useState(false);
  const [explicitConfirmChecked, setExplicitConfirmChecked] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isPlacing, setIsPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!selectedAddressId && addresses.length > 0) {
      const def = addresses.find((a) => a.isDefault) ?? addresses[0];
      if (def) setSelectedAddressId(def.id);
    }
  }, [addresses, selectedAddressId]);

  useEffect(() => {
    if (!preview || placedOrder) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [preview, placedOrder]);

  const isExpired =
    preview !== null && new Date(preview.expiresAt).getTime() <= nowMs;

  async function handleGeneratePreview() {
    if (!selectedAddressId) {
      setError("Please select or add a delivery address first.");
      return;
    }
    setError(null);
    setHighValueApproved(false);
    setExplicitConfirmChecked(false);
    setIsPreviewing(true);
    try {
      const result = await api.orders.preview({
        addressId: selectedAddressId,
        specialInstructions: specialInstructions.trim() || undefined,
      });
      setPreview(result);
      setNowMs(Date.now());
      notify({
        tone: "info",
        title: "Order preview ready",
        description: "Review every detail carefully before confirming.",
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not generate order preview.",
      );
    } finally {
      setIsPreviewing(false);
    }
  }

  async function handleApproveHighValue() {
    if (!preview) return;
    setError(null);
    setIsApproving(true);
    try {
      await api.orders.approveHighValue(preview.confirmationId);
      setHighValueApproved(true);
      notify({
        tone: "success",
        title: "High-value order approved",
        description: "You may now confirm and place this order.",
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not approve high-value order.",
      );
    } finally {
      setIsApproving(false);
    }
  }

  async function handlePlaceOrder() {
    if (!preview) return;
    setError(null);
    setIsPlacing(true);
    try {
      const order = await api.orders.place(preview.confirmationId);
      setPlacedOrder(order);
      setPreview(null);
      await refreshCart();
      notify({
        tone: "success",
        title: `Order ${order.orderNumber} placed`,
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not place order. Try a fresh preview.",
      );
    } finally {
      setIsPlacing(false);
    }
  }

  // Confirmed success screen (only shown after real backend order creation)
  if (placedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="rounded-xl border border-success/30 bg-surface p-8 text-center shadow-[var(--tg-shadow-md)]"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.2em] text-success">
            Order Confirmed
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium text-foreground">
            Thank you — your order is placed
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Order number{" "}
            <strong className="font-mono text-foreground">{placedOrder.orderNumber}</strong>{" "}
            from <strong>{placedOrder.restaurant.name}</strong>
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-4 rounded-lg border border-border bg-surface-muted p-4 text-left text-sm">
            <div>
              <dt className="text-xs text-subtle-foreground">Status</dt>
              <dd className="mt-0.5 font-semibold text-foreground">{placedOrder.status}</dd>
            </div>
            <div>
              <dt className="text-xs text-subtle-foreground">Total charged</dt>
              <dd className="mt-0.5 font-bold text-primary tabular-price">
                {formatInr(placedOrder.pricing.total)}
              </dd>
            </div>
          </dl>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={`/orders/${encodeURIComponent(placedOrder.id)}`}
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              Track order
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/discover"
              className={buttonVariants({ variant: "outline", size: "md" })}
            >
              Discover more
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  if (cartLoading || addrLoading) {
    return (
      <div className="mx-auto max-w-[var(--tg-container-max)] px-4 py-10 sm:px-6 lg:px-8">
        <Skeleton className="h-9 w-48" />
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <Skeleton className="h-64 rounded-xl lg:col-span-7" />
          <Skeleton className="h-64 rounded-xl lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (cart.items.length === 0 || !cart.restaurant) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title="Nothing to check out yet"
          description="Add dishes from an open restaurant before generating a checkout preview."
          action={
            <Link href="/discover" className={buttonVariants({ variant: "primary", size: "md" })}>
              Browse restaurants
            </Link>
          }
        />
      </div>
    );
  }

  const canPlace =
    preview !== null &&
    !isExpired &&
    explicitConfirmChecked &&
    (!preview.requiresHighValueApproval || highValueApproved);

  return (
    <div className="mx-auto max-w-[var(--tg-container-max)] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Secure Checkout
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium text-foreground sm:text-4xl">
          Preview & confirm your order
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Nothing is placed until you review the server-generated preview and explicitly
          confirm.
        </p>

        {/* Step Indicator */}
        <ol className="mt-5 flex flex-wrap items-center gap-3 text-xs font-semibold">
          <li
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1",
              !preview
                ? "border-primary bg-primary text-primary-foreground"
                : "border-success/30 bg-success-soft text-success",
            )}
          >
            <span>1</span> Address & details
          </li>
          <li
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1",
              preview && !preview.requiresHighValueApproval
                ? "border-primary bg-primary text-primary-foreground"
                : preview?.requiresHighValueApproval && !highValueApproved
                  ? "border-warning bg-warning-soft text-warning"
                  : "border-border bg-surface text-muted-foreground",
            )}
          >
            <span>2</span> Review preview
          </li>
          <li
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1",
              canPlace
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-muted-foreground",
            )}
          >
            <span>3</span> Explicit confirmation
          </li>
        </ol>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-lg border border-error/30 bg-error-soft px-4 py-3 text-sm text-error"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left column: Address & Instructions */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-border bg-surface p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-medium text-foreground">
                Delivery address
              </h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAddDialogOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add address
              </Button>
            </div>

            {addresses.length === 0 ? (
              <div className="mt-4 rounded-md border border-dashed border-border-strong bg-surface-muted/50 p-6 text-center text-sm text-muted-foreground">
                Add a delivery address to generate your order preview.
              </div>
            ) : (
              <div className="mt-4 grid gap-3">
                {addresses.map((addr) => {
                  const active = addr.id === selectedAddressId;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        setSelectedAddressId(addr.id);
                        setPreview(null);
                      }}
                      aria-pressed={active}
                      className={cn(
                        "flex items-start justify-between gap-3 rounded-lg border p-4 text-left transition",
                        active
                          ? "border-primary bg-primary-soft/60 ring-1 ring-primary"
                          : "border-border-strong bg-background hover:bg-surface-muted",
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                            {addr.label}
                          </span>
                          {addr.isDefault ? <Badge tone="primary">Default</Badge> : null}
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-foreground">
                          {addr.recipientName} · {addr.phoneNumber}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {addr.addressLine1}
                          {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}, {addr.city},{" "}
                          {addr.state} {addr.postalCode}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-surface p-6">
            <FieldLabel htmlFor="checkout-notes">
              Special instructions (optional)
            </FieldLabel>
            <Textarea
              id="checkout-notes"
              maxLength={500}
              placeholder="e.g. Ring the bell once, pack chutneys separately."
              value={specialInstructions}
              onChange={(e) => {
                setSpecialInstructions(e.target.value);
                setPreview(null);
              }}
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Generating a preview re-checks restaurant status, diet, allergens, and live
                pricing on the server.
              </p>
              <Button
                type="button"
                size="md"
                variant={preview ? "secondary" : "primary"}
                disabled={!selectedAddressId}
                isLoading={isPreviewing}
                onClick={() => void handleGeneratePreview()}
              >
                {preview ? "Refresh preview" : "Generate order preview"}
              </Button>
            </div>
          </section>
        </div>

        {/* Right column: Preview & Confirmation */}
        <aside className="lg:col-span-5">
          <div className="sticky top-[calc(var(--tg-nav-height)+1.5rem)] rounded-xl border border-border-strong bg-surface p-6 shadow-[var(--tg-shadow-sm)]">
            {!preview ? (
              <div>
                <h2 className="font-display text-xl font-medium text-foreground">
                  Cart snapshot
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {cart.restaurant.name} · {cart.itemCount}{" "}
                  {cart.itemCount === 1 ? "item" : "items"}
                </p>
                <ul className="mt-4 divide-y divide-border text-sm">
                  {cart.items.map((item) => (
                    <li key={item.id} className="flex justify-between py-2.5">
                      <span className="pr-3 text-foreground">
                        {item.quantity} × {item.dish.name}
                      </span>
                      <span className="font-semibold tabular-price">
                        {formatInr(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex justify-between border-t border-border pt-3 text-base font-bold">
                  <span>Estimated subtotal</span>
                  <span className="text-primary tabular-price">
                    {formatInr(cart.subtotal)}
                  </span>
                </div>
                <p className="mt-4 rounded-md bg-surface-muted p-3 text-xs text-muted-foreground">
                  Select an address and click <strong>Generate order preview</strong> to
                  lock a server confirmation ID and see final pricing.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-medium text-foreground">
                    Verified preview
                  </h2>
                  <Badge tone={isExpired ? "error" : "info"}>
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {isExpired
                      ? "Expired"
                      : `Expires in ${formatRelativeTimeLeft(preview.expiresAt, nowMs)}`}
                  </Badge>
                </div>

                <p className="mt-1 text-xs text-muted-foreground">
                  {preview.restaurant.name} · {preview.deliveryAddress.label} (
                  {preview.deliveryAddress.city})
                </p>

                <ul className="mt-4 divide-y divide-border text-sm">
                  {preview.items.map((item) => (
                    <li key={item.dishId} className="flex justify-between py-2.5">
                      <span className="pr-3 text-foreground">
                        {item.quantity} × {item.dishName}
                      </span>
                      <span className="font-semibold tabular-price">
                        {formatInr(item.itemSubtotal)}
                      </span>
                    </li>
                  ))}
                </ul>

                <dl className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <dt>Subtotal</dt>
                    <dd className="tabular-price">{formatInr(preview.pricing.subtotal)}</dd>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <dt>Delivery fee</dt>
                    <dd className="tabular-price">
                      {formatInr(preview.pricing.deliveryFee)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <dt>Platform fee</dt>
                    <dd className="tabular-price">
                      {formatInr(preview.pricing.platformFee)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <dt>Tax</dt>
                    <dd className="tabular-price">{formatInr(preview.pricing.tax)}</dd>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <dt>Discount</dt>
                    <dd className="tabular-price">
                      -{formatInr(preview.pricing.discount)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-border-strong pt-3 text-base font-bold text-foreground">
                    <dt>Final total ({preview.pricing.currency})</dt>
                    <dd className="text-primary tabular-price">
                      {formatInr(preview.pricing.total)}
                    </dd>
                  </div>
                </dl>

                {preview.estimatedDeliveryMinutes !== null ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Estimated delivery: <strong>{preview.estimatedDeliveryMinutes} mins</strong>{" "}
                    (simulated Haversine estimate)
                  </p>
                ) : null}

                {/* Separate High-Value Approval Step (> ₹2,000) */}
                {preview.requiresHighValueApproval ? (
                  <div className="mt-5 rounded-lg border border-warning/40 bg-warning-soft p-4">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck
                        className="mt-0.5 h-5 w-5 shrink-0 text-warning"
                        aria-hidden="true"
                      />
                      <div className="text-xs leading-relaxed text-warning">
                        <p className="font-bold">High-value approval required</p>
                        <p className="mt-1">
                          This order exceeds {formatInr(preview.highValueThreshold)}. Explicit
                          approval is required on the server before placement.
                        </p>
                      </div>
                    </div>
                    {highValueApproved ? (
                      <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-success">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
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
                        className="mt-3 w-full"
                      >
                        Approve order above {formatInr(preview.highValueThreshold)}
                      </Button>
                    )}
                  </div>
                ) : null}

                {/* Explicit Confirmation Checkbox */}
                <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-surface-muted/60 p-3 text-xs leading-relaxed text-foreground">
                  <input
                    type="checkbox"
                    checked={explicitConfirmChecked}
                    disabled={isExpired}
                    onChange={(e) => setExplicitConfirmChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-primary"
                  />
                  <span>
                    I have reviewed the items, delivery address, and final total of{" "}
                    <strong className="tabular-price">
                      {formatInr(preview.pricing.total)}
                    </strong>{" "}
                    and confirm placing this order.
                  </span>
                </label>

                <Button
                  type="button"
                  size="lg"
                  disabled={!canPlace}
                  isLoading={isPlacing}
                  onClick={() => void handlePlaceOrder()}
                  className="mt-5 w-full"
                >
                  Place order · {formatInr(preview.pricing.total)}
                </Button>

                {isExpired ? (
                  <p className="mt-2.5 text-center text-xs font-medium text-error">
                    This preview expired. Refresh preview to continue.
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </aside>
      </div>

      <AddressFormDialog
        open={addDialogOpen}
        onClose={() => setAddDialogOpen(false)}
        onSubmit={async (input) => {
          const created = await createAddress(input);
          setSelectedAddressId(created.id);
          setPreview(null);
          notify({ tone: "success", title: "Address added" });
        }}
      />
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <ProtectedRoute>
      <CheckoutContent />
    </ProtectedRoute>
  );
}
