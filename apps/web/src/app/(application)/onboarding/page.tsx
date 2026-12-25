"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Check, ShieldAlert } from "lucide-react";
import { ProtectedRoute } from "@/components/feedback/protected-route";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { useProfile } from "@/hooks/use-profile";
import { ApiError } from "@/lib/api-client";
import {
  DIET_OPTIONS,
  KNOWN_ALLERGENS,
  SPICE_LABELS,
  SUPPORTED_CITIES,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import type { Diet } from "@/types/api";

function OnboardingContent() {
  const router = useRouter();
  const { profile, updateProfile, isSaving } = useProfile();
  const { notify } = useToast();

  const [diet, setDiet] = useState<Diet>(profile?.diet ?? "VEG");
  const [allergens, setAllergens] = useState<string[]>(profile?.allergens ?? []);
  const [preferredCity, setPreferredCity] = useState(profile?.preferredCity ?? "");
  const [budget, setBudget] = useState(profile?.budget ? String(profile.budget) : "");
  const [spicePreference, setSpicePreference] = useState<string>(
    profile?.spicePreference !== null && profile?.spicePreference !== undefined
      ? String(profile.spicePreference)
      : "",
  );
  const [error, setError] = useState<string | null>(null);

  function toggleAllergen(id: string) {
    setAllergens((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const budgetNum = budget.trim() ? Number(budget) : null;
    if (budgetNum !== null && (Number.isNaN(budgetNum) || budgetNum <= 0)) {
      setError("Enter a valid positive budget amount in INR, or leave it blank.");
      return;
    }

    try {
      await updateProfile({
        diet,
        allergens,
        preferredCity: preferredCity || null,
        budget: budgetNum,
        spicePreference: spicePreference !== "" ? Number(spicePreference) : null,
      });
      notify({
        tone: "success",
        title: "Preferences saved",
        description: "Menu and cart safety checks now reflect your profile.",
      });
      router.push(
        preferredCity
          ? `/discover?city=${encodeURIComponent(preferredCity)}`
          : "/discover",
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not save preferences. Try again.",
      );
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
        Step 1 of 1 · Personalize
      </p>
      <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
        Tell us how you eat
      </h1>
      <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Your selections are saved to your account and enforced on the server whenever you
        add dishes to your cart or preview an order.
      </p>

      <form onSubmit={handleSave} className="mt-8 space-y-8">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-error/30 bg-error-soft px-4 py-3 text-sm text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Diet Selection */}
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground">
            Preferred diet
          </legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {DIET_OPTIONS.map((opt) => {
              const selected = diet === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDiet(opt.value)}
                  aria-pressed={selected}
                  className={cn(
                    "flex flex-col items-start rounded-lg border p-4 text-left transition",
                    selected
                      ? "border-primary bg-primary-soft/70 ring-1 ring-primary"
                      : "border-border-strong bg-surface hover:bg-surface-muted",
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-display text-lg font-medium text-foreground">
                      {opt.label}
                    </span>
                    <span
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded-full border",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border-strong",
                      )}
                    >
                      {selected ? <Check className="h-3 w-3" /> : null}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Allergens */}
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground">
            Allergens to exclude
          </legend>
          <p className="mt-1 text-xs text-muted-foreground">
            Select any recorded allergens you need excluded from cart additions and order previews.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {KNOWN_ALLERGENS.map((item) => {
              const active = allergens.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleAllergen(item.id)}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-sm font-medium transition",
                    active
                      ? "border-warning bg-warning-soft text-warning"
                      : "border-border-strong bg-surface text-foreground hover:bg-surface-muted",
                  )}
                >
                  {active ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                  {item.label}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-start gap-2 rounded-md border border-border bg-surface-muted/70 p-3 text-xs text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              Leaving allergens blank does not guarantee a dish is medically safe. Allergen
              filtering relies on recorded menu metadata — confirm severe allergies directly
              with the kitchen.
            </span>
          </div>
        </fieldset>

        {/* Optional Fields */}
        <div className="grid gap-5 border-t border-border pt-6 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="onb-city">Preferred city (optional)</FieldLabel>
            <Select
              id="onb-city"
              value={preferredCity}
              onChange={(e) => setPreferredCity(e.target.value)}
            >
              <option value="">Any city</option>
              {SUPPORTED_CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="onb-budget">Typical budget ₹ (optional)</FieldLabel>
            <Input
              id="onb-budget"
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 500"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="onb-spice">Spice preference (optional)</FieldLabel>
            <Select
              id="onb-spice"
              value={spicePreference}
              onChange={(e) => setSpicePreference(e.target.value)}
            >
              <option value="">No preference</option>
              {Object.entries(SPICE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {val} — {label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push("/discover")}
          >
            Skip optional setup
          </Button>
          <Button type="submit" size="lg" isLoading={isSaving}>
            Save & explore restaurants
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <ProtectedRoute>
      <OnboardingContent />
    </ProtectedRoute>
  );
}
