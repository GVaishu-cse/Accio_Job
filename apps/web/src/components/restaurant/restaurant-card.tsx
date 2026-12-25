import React from "react";
import Link from "next/link";
import { ArrowUpRight, Clock, MapPin, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatOpenHours, formatPriceBand, formatRating } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Restaurant } from "@/types/api";

const CUISINE_ACCENT: Record<string, string> = {
  "South Indian": "border-t-[#1f6a44]",
  "North Indian": "border-t-[#c95d24]",
  Biryani: "border-t-[#9a5b08]",
  Seafood: "border-t-[#23536b]",
  Chinese: "border-t-[#8c2d2d]",
  Desserts: "border-t-[#7a4f36]",
  Healthy: "border-t-[#4f6f1f]",
  "Street Food": "border-t-[#b85d19]",
};

export function RestaurantCard({
  restaurant,
  featured = false,
}: {
  restaurant: Restaurant;
  featured?: boolean;
}) {
  const accentBorder = CUISINE_ACCENT[restaurant.cuisine] ?? "border-t-primary";

  return (
    <Link
      href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
      className={cn(
        "group relative flex h-full flex-col justify-between rounded-lg border border-border border-t-[3px] bg-surface p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[var(--tg-shadow-md)] focus-visible:outline-2 focus-visible:outline-primary",
        accentBorder,
        featured && "sm:col-span-2 sm:p-6 lg:col-span-2 bg-[var(--tg-surface-elevated)]",
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-medium text-subtle-foreground">
              {restaurant.id}
            </span>
            <Badge tone={restaurant.isOpen ? "success" : "neutral"}>
              {restaurant.isOpen ? "Open now" : "Closed"}
            </Badge>
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
              {restaurant.cuisine}
            </span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary tabular-price">
            <Star className="h-3 w-3 fill-primary text-primary" aria-hidden="true" />
            {formatRating(restaurant.rating)}
          </span>
        </div>

        <div className="mt-3 flex items-start justify-between gap-3">
          <h3
            className={cn(
              "font-display font-medium leading-snug text-foreground transition-colors group-hover:text-primary",
              featured ? "text-2xl sm:text-[26px]" : "text-xl",
            )}
          >
            {restaurant.name}
          </h3>
          <ArrowUpRight
            className="mt-1 h-4 w-4 shrink-0 text-subtle-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
            aria-hidden="true"
          />
        </div>

        {/* Untrusted dataset text is always rendered as plain text node. */}
        <p
          className={cn(
            "mt-2 text-sm leading-relaxed text-muted-foreground",
            featured ? "line-clamp-3 max-w-2xl" : "line-clamp-2",
          )}
        >
          {restaurant.description}
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-subtle-foreground" aria-hidden="true" />
            {restaurant.city}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-subtle-foreground" aria-hidden="true" />
            {formatOpenHours(restaurant.openHours)}
          </span>
        </div>
        <span
          className="font-semibold text-foreground tabular-price"
          aria-label={`Price band ${restaurant.priceBand} of 4`}
        >
          {formatPriceBand(restaurant.priceBand)}
          <span className="text-border-strong">
            {"₹".repeat(Math.max(0, 4 - restaurant.priceBand))}
          </span>
        </span>
      </div>
    </Link>
  );
}
