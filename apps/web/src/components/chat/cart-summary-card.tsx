import React from "react";
import Link from "next/link";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { formatInr } from "@/lib/formatters";
import type { ChatCartSnapshot } from "@/types/chat";

export function CartSummaryCard({ cart }: { cart: ChatCartSnapshot }) {
  return (
    <div className="mt-3 rounded-lg border border-primary/25 bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
          Live Cart Snapshot
        </span>
        <span className="text-xs text-muted-foreground tabular-price">
          {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
        </span>
      </div>

      {cart.itemCount === 0 || !cart.restaurant ? (
        <p className="mt-2 text-xs text-muted-foreground">Your cart is currently empty.</p>
      ) : (
        <>
          <p className="mt-1.5 font-display text-base font-medium text-foreground">
            {cart.restaurant.name}
          </p>
          <ul className="mt-2.5 divide-y divide-border text-xs">
            {cart.items.map((item, idx) => (
              <li
                key={item.id ?? `${item.dishId}-${idx}`}
                className="flex justify-between py-1.5"
              >
                <span className="text-foreground">
                  {item.quantity} × {item.dish?.name ?? item.dishId}
                </span>
                <span className="font-semibold tabular-price">
                  {formatInr(item.subtotal ?? item.unitPrice)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2.5">
            <span className="text-xs font-semibold text-foreground">Subtotal</span>
            <span className="text-sm font-bold text-primary tabular-price">
              {formatInr(cart.subtotal)}
            </span>
          </div>
          <div className="mt-3 flex gap-2">
            <Link
              href="/cart"
              className={buttonVariants({ variant: "outline", size: "sm", className: "flex-1" })}
            >
              Open cart
            </Link>
            <Link
              href="/checkout"
              className={buttonVariants({ variant: "primary", size: "sm", className: "flex-1" })}
            >
              Checkout
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
