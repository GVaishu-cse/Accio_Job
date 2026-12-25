"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { Order, OrderStatus, PaginationMeta } from "@/types/api";

export function useOrders(params: { status?: OrderStatus; page?: number; limit?: number }) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const key = JSON.stringify(params);

  const fetchOrders = useCallback(
    async (signal?: AbortSignal) => {
      if (!isAuthenticated) {
        setOrders([]);
        setMeta(null);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        const res = await api.orders.list(
          JSON.parse(key) as { status?: OrderStatus; page?: number; limit?: number },
          signal,
        );
        setOrders(res.data);
        setMeta(res.meta);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof ApiError ? err.message : "Unable to load your orders.");
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [isAuthenticated, key],
  );

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    void fetchOrders(controller.signal);
    return () => controller.abort();
  }, [authLoading, fetchOrders]);

  return { orders, meta, isLoading, error, refetch: () => fetchOrders() };
}
