import React from "react";
import Link from "next/link";
import { ArrowUpRight, MapPin, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatPriceBand, formatRating } from "@/lib/formatters";
import type { Restaurant } from "@/types/api";

export function ChatRestaurantResultGrid({
  restaurants,
}: {
  restaurants: Restaurant[];
}) {
  if (restaurants.length === 0) return null;

  return (
    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
      {restaurants.map((r) => (
        <Link
          key={r.id}
          href={`/restaurants/${encodeURIComponent(r.id)}`}
          className="group flex flex-col justify-between rounded-lg border border-border-strong bg-surface p-3.5 transition hover:border-primary hover:shadow-[var(--tg-shadow-xs)]"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] text-subtle-foreground">{r.id}</span>
                <Badge tone={r.isOpen ? "success" : "neutral"}>
                  {r.isOpen ? "Open" : "Closed"}
                </Badge>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-primary tabular-price">
                <Star className="h-3 w-3 fill-primary text-primary" aria-hidden="true" />
                {formatRating(r.rating)}
              </span>
            </div>
            <div className="mt-1.5 flex items-start justify-between gap-2">
              <h4 className="font-display text-base font-medium text-foreground group-hover:text-primary">
                {r.name}
              </h4>
              <ArrowUpRight
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-subtle-foreground group-hover:text-primary"
                aria-hidden="true"
              />
            </div>
            {/* Plain text node — never executable HTML. */}
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
              {r.description}
            </p>
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {r.city} · {r.cuisine}
            </span>
            <span className="font-semibold text-foreground">
              {formatPriceBand(r.priceBand)}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
