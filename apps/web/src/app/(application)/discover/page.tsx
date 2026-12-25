"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { EmptyState, ErrorState, Skeleton } from "@/components/feedback/states";
import { RestaurantCard } from "@/components/restaurant/restaurant-card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useRestaurants } from "@/hooks/use-restaurants";
import { SUPPORTED_CITIES, SUPPORTED_CUISINES } from "@/lib/constants";
import { cn } from "@/lib/utils";

function DiscoverContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [searchInput, setSearchInput] = useState(searchParams.get("search") ?? "");
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [city, setCity] = useState(searchParams.get("city") ?? "");
  const [cuisine, setCuisine] = useState(searchParams.get("cuisine") ?? "");
  const [minRating, setMinRating] = useState(searchParams.get("minRating") ?? "");
  const [maxPriceBand, setMaxPriceBand] = useState(searchParams.get("maxPriceBand") ?? "");
  const [isOpenOnly, setIsOpenOnly] = useState(searchParams.get("isOpen") === "true");
  const [sort, setSort] = useState(searchParams.get("sort") ?? "rating:desc");
  const [page, setPage] = useState(Number(searchParams.get("page") ?? 1) || 1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Sync URL query params for shareable discovery views.
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (city) params.set("city", city);
    if (cuisine) params.set("cuisine", cuisine);
    if (minRating) params.set("minRating", minRating);
    if (maxPriceBand) params.set("maxPriceBand", maxPriceBand);
    if (isOpenOnly) params.set("isOpen", "true");
    if (sort !== "rating:desc") params.set("sort", sort);
    if (page > 1) params.set("page", String(page));
    const q = params.toString();
    router.replace(q ? `/discover?${q}` : "/discover", { scroll: false });
  }, [search, city, cuisine, minRating, maxPriceBand, isOpenOnly, sort, page, router]);

  const [sortBy, sortOrder] = sort.split(":") as [
    "name" | "rating" | "priceBand" | "city",
    "asc" | "desc",
  ];

  const { restaurants, meta, isLoading, error, refetch } = useRestaurants({
    city: city || undefined,
    cuisine: cuisine || undefined,
    search: search || undefined,
    minRating: minRating ? Number(minRating) : undefined,
    maxPriceBand: maxPriceBand ? Number(maxPriceBand) : undefined,
    isOpen: isOpenOnly ? true : undefined,
    page,
    limit: 11,
    sortBy,
    sortOrder,
  });

  const activeFilterCount = [city, cuisine, minRating, maxPriceBand, search].filter(Boolean).length + (isOpenOnly ? 1 : 0);

  function resetFilters() {
    setSearchInput("");
    setSearch("");
    setCity("");
    setCuisine("");
    setMinRating("");
    setMaxPriceBand("");
    setIsOpenOnly(false);
    setSort("rating:desc");
    setPage(1);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  return (
    <div className="mx-auto max-w-[var(--tg-container-max)] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Discover
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
            {city ? `Kitchens in ${city}` : "Restaurants across six cities"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {meta ? (
              <>
                Showing <span className="font-semibold text-foreground tabular-price">{restaurants.length}</span> of{" "}
                <span className="font-semibold text-foreground tabular-price">{meta.total}</span> live listings
              </>
            ) : (
              "Live catalog served directly from our database."
            )}
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex w-full gap-2 lg:max-w-md">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-subtle-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Search restaurants"
              placeholder="Search restaurants…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-10"
            />
          </div>
          <Button type="submit" size="md">
            Search
          </Button>
        </form>
      </div>

      {/* City quick-chips */}
      <div className="no-scrollbar mt-5 flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => {
            setCity("");
            setPage(1);
          }}
          className={cn(
            "shrink-0 rounded-md border px-3.5 py-1.5 text-xs font-semibold transition",
            !city
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border-strong bg-surface text-foreground hover:bg-surface-muted",
          )}
        >
          All cities
        </button>
        {SUPPORTED_CITIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setCity(c === city ? "" : c);
              setPage(1);
            }}
            className={cn(
              "shrink-0 rounded-md border px-3.5 py-1.5 text-xs font-semibold transition",
              city === c
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border-strong bg-surface text-foreground hover:bg-surface-muted",
            )}
          >
            {c}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setFiltersOpen((p) => !p)}
          className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3.5 py-1.5 text-xs font-semibold text-foreground lg:hidden"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
        </button>
      </div>

      {/* Filter Bar */}
      <div
        className={cn(
          "mt-4 grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid lg:grid-cols-5",
          filtersOpen ? "grid" : "hidden lg:grid",
        )}
      >
        <Select
          aria-label="Filter by cuisine"
          value={cuisine}
          onChange={(e) => {
            setCuisine(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All cuisines</option>
          {SUPPORTED_CUISINES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Minimum rating"
          value={minRating}
          onChange={(e) => {
            setMinRating(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Any rating</option>
          <option value="3.5">3.5+ stars</option>
          <option value="4">4.0+ stars</option>
          <option value="4.5">4.5+ stars</option>
        </Select>

        <Select
          aria-label="Maximum price band"
          value={maxPriceBand}
          onChange={(e) => {
            setMaxPriceBand(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Any price band</option>
          <option value="1">₹ — Budget</option>
          <option value="2">₹₹ — Moderate</option>
          <option value="3">₹₹₹ — Upscale</option>
          <option value="4">₹₹₹₹ — Fine dining</option>
        </Select>

        <Select
          aria-label="Sort restaurants"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
        >
          <option value="rating:desc">Highest rated</option>
          <option value="name:asc">Name (A–Z)</option>
          <option value="priceBand:asc">Price: Low to high</option>
          <option value="priceBand:desc">Price: High to low</option>
        </Select>

        <div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
            <input
              type="checkbox"
              checked={isOpenOnly}
              onChange={(e) => {
                setIsOpenOnly(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-border-strong accent-primary"
            />
            Open now
          </label>
          {activeFilterCount > 0 ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          ) : null}
        </div>
      </div>

      {/* Results */}
      <div className="mt-8">
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton
                key={idx}
                className={cn("h-48 rounded-lg", idx === 0 && "sm:col-span-2")}
              />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Could not load restaurants"
            message={error}
            onRetry={() => void refetch()}
          />
        ) : restaurants.length === 0 ? (
          <EmptyState
            title="No restaurants match those filters"
            description="Try widening your rating, price band, or city selection to see more open kitchens."
            action={
              <Button variant="outline" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset all filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {restaurants.map((restaurant, idx) => (
                <RestaurantCard
                  key={restaurant.id}
                  restaurant={restaurant}
                  featured={page === 1 && idx === 0}
                />
              ))}
            </div>

            {meta && meta.totalPages > 1 ? (
              <div className="mt-10 flex items-center justify-between border-t border-border pt-6">
                <p className="text-xs text-muted-foreground">
                  Page <span className="font-semibold text-foreground">{meta.page}</span> of{" "}
                  <span className="font-semibold text-foreground">{meta.totalPages}</span>
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!meta.hasPrevPage}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!meta.hasNextPage}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[var(--tg-container-max)] px-4 py-12 sm:px-6 lg:px-8">
          <Skeleton className="h-10 w-64" />
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-48 sm:col-span-2" />
            <Skeleton className="h-48" />
          </div>
        </div>
      }
    >
      <DiscoverContent />
    </Suspense>
  );
}
