"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, MapPin, ShieldAlert } from "lucide-react";
import { ProtectedRoute } from "@/components/feedback/protected-route";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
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

function ProfileContent() {
  const { user } = useAuth();
  const { profile, updateProfile, isSaving } = useProfile();
  const { notify } = useToast();

  const [diet, setDiet] = useState<Diet>("VEG");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [preferredCity, setPreferredCity] = useState("");
  const [budget, setBudget] = useState("");
  const [spicePreference, setSpicePreference] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDiet(profile.diet);
    setAllergens(profile.allergens);
    setPreferredCity(profile.preferredCity ?? "");
    setBudget(profile.budget !== null ? String(profile.budget) : "");
    setSpicePreference(
      profile.spicePreference !== null ? String(profile.spicePreference) : "",
    );
  }, [profile]);

  function toggleAllergen(id: string) {
    setAllergens((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const budgetNum = budget.trim() ? Number(budget) : null;
    if (budgetNum !== null && (Number.isNaN(budgetNum) || budgetNum <= 0)) {
      setError("Budget must be a positive number in INR.");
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
        title: "Dietary profile updated",
        description: "New guardrails apply immediately to cart and checkout checks.",
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not update profile.",
      );
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Account
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium text-foreground sm:text-4xl">
            Profile & dietary guardrails
          </h1>
        </div>
        <Link
          href="/addresses"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <MapPin className="h-4 w-4" aria-hidden="true" />
          Manage addresses
        </Link>
      </div>

      {/* Read-only account info */}
      <section className="mt-8 rounded-xl border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-medium text-foreground">
          Account details
        </h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs uppercase tracking-wider text-subtle-foreground">
              Full name
            </dt>
            <dd className="mt-1 font-semibold text-foreground">{user?.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-subtle-foreground">
              Email
            </dt>
            <dd className="mt-1 font-semibold text-foreground break-all">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-subtle-foreground">
              Phone
            </dt>
            <dd className="mt-1 font-semibold text-foreground">
              {user?.phoneNumber || "Not provided"}
            </dd>
          </div>
        </dl>
      </section>

      {/* Editable dietary profile */}
      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-6 rounded-xl border border-border bg-surface p-6"
      >
        <div>
          <h2 className="font-display text-xl font-medium text-foreground">
            Dietary preferences
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Enforced deterministically on the backend for cart additions and order previews.
          </p>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-md border border-error/30 bg-error-soft px-4 py-3 text-sm text-error"
          >
            {error}
          </div>
        ) : null}

        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Diet
          </legend>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            {DIET_OPTIONS.map((opt) => {
              const selected = diet === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDiet(opt.value)}
                  aria-pressed={selected}
                  className={cn(
                    "flex flex-col items-start rounded-lg border p-3.5 text-left transition",
                    selected
                      ? "border-primary bg-primary-soft/70 ring-1 ring-primary"
                      : "border-border-strong bg-background hover:bg-surface-muted",
                  )}
                >
                  <span className="font-semibold text-foreground">{opt.label}</span>
                  <span className="mt-0.5 text-xs text-muted-foreground">
                    {opt.description}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Excluded allergens
          </legend>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {KNOWN_ALLERGENS.map((item) => {
              const active = allergens.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleAllergen(item.id)}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition",
                    active
                      ? "border-warning bg-warning-soft text-warning"
                      : "border-border-strong bg-background text-foreground hover:bg-surface-muted",
                  )}
                >
                  {active ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                  {item.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 flex items-start gap-1.5 text-[11px] text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
            Allergen filtering relies on recorded menu data and does not replace confirming
            severe allergies with the restaurant.
          </p>
        </fieldset>

        <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="prof-city">Preferred city</FieldLabel>
            <Select
              id="prof-city"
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
            <FieldLabel htmlFor="prof-budget">Budget ₹</FieldLabel>
            <Input
              id="prof-budget"
              type="number"
              min="1"
              placeholder="e.g. 500"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="prof-spice">Spice preference</FieldLabel>
            <Select
              id="prof-spice"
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

        <div className="flex justify-end border-t border-border pt-4">
          <Button type="submit" size="md" isLoading={isSaving}>
            Save preferences
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  );
}
