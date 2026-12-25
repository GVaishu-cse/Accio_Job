"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api, ApiError } from "@/lib/api-client";
import type { CartView } from "@/types/api";
import { useAuth } from "./auth-provider";

const EMPTY_CART: CartView = {
  id: null,
  status: "EMPTY",
  restaurant: null,
  items: [],
  subtotal: "0.00",
  itemCount: 0,
  updatedAt: null,
};

interface CartContextValue {
  cart: CartView;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  refreshCart: () => Promise<CartView>;
  addItem: (dishId: string, quantity: number) => Promise<CartView>;
  updateItem: (itemId: string, quantity: number) => Promise<CartView>;
  removeItem: (itemId: string) => Promise<CartView>;
  clearCart: () => Promise<CartView>;
  replaceRestaurant: (dishId: string, quantity: number) => Promise<CartView>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [cart, setCart] = useState<CartView>(EMPTY_CART);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCart(EMPTY_CART);
      setError(null);
      return EMPTY_CART;
    }
    setIsLoading(true);
    setError(null);
    try {
      const next = await api.cart.get();
      setCart(next);
      return next;
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Failed to load your cart.";
      setError(message);
      return EMPTY_CART;
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setCart(EMPTY_CART);
      setError(null);
      return;
    }
    void refreshCart();
  }, [authLoading, isAuthenticated, refreshCart]);

  const addItem = useCallback(async (dishId: string, quantity: number) => {
    setIsMutating(true);
    setError(null);
    try {
      const next = await api.cart.addItem(dishId, quantity);
      setCart(next);
      return next;
    } finally {
      setIsMutating(false);
    }
  }, []);

  const updateItem = useCallback(async (itemId: string, quantity: number) => {
    setIsMutating(true);
    setError(null);
    try {
      const next = await api.cart.updateItem(itemId, quantity);
      setCart(next);
      return next;
    } finally {
      setIsMutating(false);
    }
  }, []);

  const removeItem = useCallback(async (itemId: string) => {
    setIsMutating(true);
    setError(null);
    try {
      const next = await api.cart.removeItem(itemId);
      setCart(next);
      return next;
    } finally {
      setIsMutating(false);
    }
  }, []);

  const clearCart = useCallback(async () => {
    setIsMutating(true);
    setError(null);
    try {
      const next = await api.cart.clear();
      setCart(next);
      return next;
    } finally {
      setIsMutating(false);
    }
  }, []);

  const replaceRestaurant = useCallback(async (dishId: string, quantity: number) => {
    setIsMutating(true);
    setError(null);
    try {
      const next = await api.cart.replaceRestaurant(dishId, quantity);
      setCart(next);
      return next;
    } finally {
      setIsMutating(false);
    }
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      isLoading,
      isMutating,
      error,
      refreshCart,
      addItem,
      updateItem,
      removeItem,
      clearCart,
      replaceRestaurant,
    }),
    [
      cart,
      isLoading,
      isMutating,
      error,
      refreshCart,
      addItem,
      updateItem,
      removeItem,
      clearCart,
      replaceRestaurant,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
