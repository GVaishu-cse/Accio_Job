"use client";

import { useCallback } from "react";
import { useCart } from "@/hooks/use-cart";

/**
 * Synchronizes chat actions and MCP tool results with the single authoritative
 * backend cart shared across navigation, /cart, /restaurants/[id], and /checkout.
 * Never treats local optimistic state as confirmed backend success.
 */
export function useLiveCart() {
  const cartCtx = useCart();

  const syncFromBackend = useCallback(async () => {
    return cartCtx.refreshCart();
  }, [cartCtx]);

  return {
    ...cartCtx,
    syncFromBackend,
  };
}
