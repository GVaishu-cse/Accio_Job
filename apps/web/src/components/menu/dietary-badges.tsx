import React from "react";
import { Leaf } from "lucide-react";
import type { VegType } from "@/types/api";
import { cn } from "@/lib/utils";
import { formatAllergenLabel } from "@/lib/formatters";

export function DietaryMark({
  vegType,
  jainFriendly = false,
  compact = false,
}: {
  vegType: VegType;
  jainFriendly?: boolean;
  compact?: boolean;
}) {
  const color =
    vegType === "veg"
      ? "border-veg text-veg"
      : vegType === "egg"
        ? "border-egg text-egg"
        : "border-nonveg text-nonveg";

  const dot =
    vegType === "veg"
      ? "bg-veg"
      : vegType === "egg"
        ? "bg-egg"
        : "bg-nonveg";

  const label =
    vegType === "veg" ? "Veg" : vegType === "egg" ? "Egg" : "Non-veg";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn(
          "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border",
          color,
        )}
        title={label}
        aria-label={label}
      >
        <span className={cn("h-2 w-2 rounded-full", dot)} />
      </span>
      {!compact ? (
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
      ) : null}
      {jainFriendly ? (
        <span className="inline-flex items-center gap-1 rounded-sm border border-jain/30 bg-[#eef4e4] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-jain">
          <Leaf className="h-2.5 w-2.5" aria-hidden="true" />
          Jain
        </span>
      ) : null}
    </span>
  );
}

export function AllergenList({ allergens }: { allergens: string[] | null | undefined }) {
  if (!Array.isArray(allergens)) {
    return (
      <span className="text-[11px] font-medium text-warning">
        Allergen info unavailable
      </span>
    );
  }
  if (allergens.length === 0) {
    return (
      <span className="text-[11px] text-subtle-foreground">
        No listed allergens
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      {allergens.map((item) => (
        <span
          key={item}
          className="rounded-sm border border-warning/25 bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning"
        >
          {formatAllergenLabel(item)}
        </span>
      ))}
    </div>
  );
}

export function SpiceIndicator({ level }: { level: number }) {
  const clamped = Math.max(0, Math.min(5, Math.round(level)));
  return (
    <span
      className="inline-flex items-center gap-0.5"
      title={`Spice level ${clamped} of 5`}
      aria-label={`Spice level ${clamped} out of 5`}
    >
      {[1, 2, 3, 4, 5].map((idx) => (
        <span
          key={idx}
          className={cn(
            "h-1.5 w-1.5 rounded-full transition-colors",
            idx <= clamped ? "bg-accent" : "bg-border",
          )}
        />
      ))}
      <span className="ml-1 text-[11px] font-medium text-muted-foreground">
        {clamped}/5
      </span>
    </span>
  );
}
