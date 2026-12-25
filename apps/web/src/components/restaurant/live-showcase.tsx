import React from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { API_BASE_URL } from "@/lib/api-client";
import { RestaurantCard } from "@/components/restaurant/restaurant-card";
import { buttonVariants } from "@/components/ui/button-variants";
import type { ApiSuccessEnvelope, PaginationMeta, Restaurant } from "@/types/api";

export async function LiveRestaurantShowcase() {
  let restaurants: Restaurant[] = [];
  let totalCount: number | null = null;
  let loadError = false;

  try {
    const res = await fetch(
      `${API_BASE_URL}/api/restaurants?isOpen=true&limit=5&sortBy=rating&sortOrder=desc`,
      { cache: "no-store" },
    );
    if (res.ok) {
      const payload = (await res.json()) as ApiSuccessEnvelope<
        Restaurant[],
        PaginationMeta
      >;
      restaurants = payload.data ?? [];
      totalCount = payload.meta?.total ?? null;
    } else {
      loadError = true;
    }
  } catch {
    loadError = true;
  }

  return (
    <section className="mx-auto max-w-[var(--tg-container-max)] px-4 py-20 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Live Directory
          </p>
          <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
            Kitchens open right now
          </h2>
        </div>
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition hover:text-accent"
        >
          Browse {totalCount ? `${totalCount} open` : "all"} restaurants
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {loadError || restaurants.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center">
          <Sparkles className="mx-auto h-5 w-5 text-primary" aria-hidden="true" />
          <h3 className="mt-3 font-display text-xl font-medium text-foreground">
            Live restaurants load directly from our catalog API
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            We never display fabricated restaurant listings. Start the Twiggy Genie backend
            API to explore the full live catalog across six cities.
          </p>
          <Link
            href="/discover"
            className={buttonVariants({ variant: "outline", size: "sm", className: "mt-5" })}
          >
            Open discovery view
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((restaurant, idx) => (
            <RestaurantCard
              key={restaurant.id}
              restaurant={restaurant}
              featured={idx === 0}
            />
          ))}
        </div>
      )}
    </section>
  );
}
