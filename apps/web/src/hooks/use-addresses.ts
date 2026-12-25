"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { AddressLabel, SafeAddress } from "@/types/api";

export interface AddressMutationInput {
  label: AddressLabel;
  recipientName: string;
  phoneNumber: string;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  isDefault?: boolean;
}

export function useAddresses() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [addresses, setAddresses] = useState<SafeAddress[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      setAddresses([]);
      setIsLoading(false);
      return [];
    }
    setIsLoading(true);
    setError(null);
    try {
      const list = await api.addresses.list();
      setAddresses(list);
      return list;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load addresses.");
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;
    void refresh();
  }, [authLoading, refresh]);

  const createAddress = useCallback(
    async (input: AddressMutationInput) => {
      const created = await api.addresses.create(input);
      await refresh();
      return created;
    },
    [refresh],
  );

  const updateAddress = useCallback(
    async (id: string, input: Partial<AddressMutationInput>) => {
      const updated = await api.addresses.update(id, input);
      await refresh();
      return updated;
    },
    [refresh],
  );

  const deleteAddress = useCallback(
    async (id: string) => {
      await api.addresses.remove(id);
      await refresh();
    },
    [refresh],
  );

  const setDefaultAddress = useCallback(
    async (id: string) => {
      const updated = await api.addresses.setDefault(id);
      await refresh();
      return updated;
    },
    [refresh],
  );

  return {
    addresses,
    isLoading,
    error,
    refresh,
    createAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
  };
}
