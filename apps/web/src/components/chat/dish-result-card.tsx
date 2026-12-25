"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Clock, Plus } from "lucide-react";
import {
  AllergenList,
  DietaryMark,
  SpiceIndicator,
} from "@/components/menu/dietary-badges";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useLiveCart } from "@/hooks/use-live-cart";
import { ApiError } from "@/lib/api-client";
import { formatInr } from "@/lib/formatters";
import { useToast } from "@/providers/toast-provider";
import type { Dish, Restaurant } from "@/types/api";

export function ChatDishResultGrid({
  restaurant,
  dishes,
}: {
  restaurant: Restaurant | null;
  dishes: Dish[];
}) {
  const { cart, addItem, replaceRestaurant, isMutating } = useLiveCart();
  const { notify } = useToast();
  const [addingId, setAddingId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ dish: Dish; message: string } | null>(null);

  if (dishes.length === 0) return null;

  async function handleAdd(dish: Dish) {
    setAddingId(dish.id);
    try {
      await addItem(dish.id, 1);
      notify({
        tone: "success",
        title: `Added ${dish.name}`,
        description: `${formatInr(dish.price)} · cart synchronized`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === "CART_RESTAURANT_CONFLICT") {
        setConflict({ dish, message: err.message });
      } else {
        notify({
          tone: "error",
          title: "Cannot add dish",
          description: err instanceof ApiError ? err.message : "Please try again.",
        });
      }
    } finally {
      setAddingId(null);
    }
  }

  async function handleConfirmReplace() {
    if (!conflict) return;
    try {
      await replaceRestaurant(conflict.dish.id, 1);
      notify({
        tone: "success",
        title: "Cart replaced",
        description: `Added ${conflict.dish.name} to a fresh cart.`,
      });
      setConflict(null);
    } catch (err) {
      notify({
        tone: "error",
        title: "Replace failed",
        description: err instanceof ApiError ? err.message : "Please try again.",
      });
    }
  }

  return (
    <div className="mt-3">
      {restaurant ? (
        <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Menu from <strong className="text-foreground">{restaurant.name}</strong>
          </span>
          <Link
            href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
            className="font-semibold text-primary hover:underline"
          >
            Open full menu
          </Link>
        </div>
      ) : null}

      <div className="grid gap-2.5 sm:grid-cols-2">
        {dishes.map((dish) => {
          const isClosed = restaurant ? !restaurant.isOpen : false;
          return (
            <div
              key={dish.id}
              className="flex flex-col justify-between rounded-lg border border-border-strong bg-surface p-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <DietaryMark
                    vegType={dish.vegType}
                    jainFriendly={dish.jainFriendly}
                    compact
                  />
                  <span className="font-mono text-[10px] text-subtle-foreground">
                    {dish.id}
                  </span>
                </div>
                <div className="mt-1.5 flex items-start justify-between gap-2">
                  <h4 className="font-display text-sm font-medium leading-snug text-foreground">
                    {dish.name}
                  </h4>
                  <span className="shrink-0 text-sm font-bold text-foreground tabular-price">
                    {formatInr(dish.price)}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                  <SpiceIndicator level={dish.spiceLevel} />
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {dish.prepMinutes}m
                  </span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
                <div className="min-w-0 flex-1">
                  <AllergenList allergens={dish.allergens} />
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={isClosed || isMutating || addingId === dish.id}
                  isLoading={addingId === dish.id}
                  onClick={() => void handleAdd(dish)}
                  className="h-8 shrink-0 px-2.5 text-xs"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  {isClosed ? "Closed" : "Add"}
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog
        open={Boolean(conflict)}
        onClose={() => setConflict(null)}
        title="Replace your current cart?"
        description="Your cart already holds items from another restaurant."
      >
        <p className="text-sm text-muted-foreground">{conflict?.message}</p>
        {cart.restaurant ? (
          <p className="mt-3 rounded-md bg-surface-muted p-2.5 text-xs text-foreground">
            Current cart: <strong>{cart.restaurant.name}</strong> ({cart.itemCount}{" "}
            items, {formatInr(cart.subtotal)})
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setConflict(null)}>
            Keep cart
          </Button>
          <Button
            variant="accent"
            size="sm"
            isLoading={isMutating}
            onClick={() => void handleConfirmReplace()}
          >
            Replace & add
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
