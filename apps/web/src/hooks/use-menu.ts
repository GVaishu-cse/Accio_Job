"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import type {
  DishWithRestaurant,
  MenuQueryParams,
  PaginationMeta,
  RestaurantDetail,
} from "@/types/api";

export function useMenu(restaurantId: string, params: MenuQueryParams) {
  const [restaurant, setRestaurant] = useState<RestaurantDetail | null>(null);
  const [dishes, setDishes] = useState<DishWithRestaurant[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [isLoadingRestaurant, setIsLoadingRestaurant] = useState(true);
  const [isLoadingDishes, setIsLoadingDishes] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const paramsKey = JSON.stringify(params);

  const fetchRestaurant = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoadingRestaurant(true);
      setError(null);
      try {
        const detail = await api.restaurants.getById(restaurantId, signal);
        setRestaurant(detail);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiError ? err.message : "Unable to load restaurant details.",
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoadingRestaurant(false);
        }
      }
    },
    [restaurantId],
  );

  const fetchMenu = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoadingDishes(true);
      try {
        const res = await api.restaurants.menu(
          restaurantId,
          JSON.parse(paramsKey) as MenuQueryParams,
          signal,
        );
        setDishes(res.data.dishes);
        setMeta(res.meta);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiError ? err.message : "Unable to load menu items.",
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoadingDishes(false);
        }
      }
    },
    [restaurantId, paramsKey],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchRestaurant(controller.signal);
    return () => controller.abort();
  }, [fetchRestaurant]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchMenu(controller.signal);
    return () => controller.abort();
  }, [fetchMenu]);

  return {
    restaurant,
    dishes,
    meta,
    isLoadingRestaurant,
    isLoadingDishes,
    error,
    refetch: () => {
      void fetchRestaurant();
      void fetchMenu();
    },
  };
}
