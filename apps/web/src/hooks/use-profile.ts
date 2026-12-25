"use client";

import { useCallback, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { Diet } from "@/types/api";

export function useProfile() {
  const { profile, setProfile, isLoading: authLoading } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateProfile = useCallback(
    async (input: {
      diet?: Diet;
      allergens?: string[];
      preferredCity?: string | null;
      budget?: number | null;
      spicePreference?: number | null;
    }) => {
      setIsSaving(true);
      setError(null);
      try {
        const updated = await api.profile.update(input);
        setProfile(updated);
        return updated;
      } catch (err) {
        const message =
          err instanceof ApiError ? err.message : "Unable to save profile preferences.";
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [setProfile],
  );

  return {
    profile,
    isLoading: authLoading,
    isSaving,
    error,
    updateProfile,
  };
}
