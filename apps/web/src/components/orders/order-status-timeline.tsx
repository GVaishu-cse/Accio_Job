import React from "react";
import {
  Bike,
  Check,
  ChefHat,
  Clock,
  Home,
  ReceiptText,
  Store,
  XCircle,
} from "lucide-react";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { OrderStatus, OrderTimelineStep } from "@/types/api";

const STAGE_TITLES: Record<Exclude<OrderStatus, "CANCELLED">, string> = {
  PLACED: "Order placed",
  ACCEPTED: "Restaurant accepted",
  PREPARING: "Food preparation",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
};

const STAGE_ICONS: Record<
  Exclude<OrderStatus, "CANCELLED">,
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  PLACED: ReceiptText,
  ACCEPTED: Store,
  PREPARING: ChefHat,
  OUT_FOR_DELIVERY: Bike,
  DELIVERED: Home,
};

export function OrderStatusTimeline({
  timeline,
  cancellation,
}: {
  timeline: OrderTimelineStep[];
  cancellation?: { reason: string; cancelledAt: string } | null;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-6">
      <h2 className="font-display text-xl font-medium text-foreground">
        Status timeline
      </h2>

      {cancellation ? (
        <div className="mt-4 flex items-start gap-3 rounded-lg border border-error/30 bg-error-soft px-4 py-3 text-sm text-error">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Cancelled on {formatDateTime(cancellation.cancelledAt)}
            </p>
            <p className="mt-0.5 text-xs opacity-90">Reason: {cancellation.reason}</p>
          </div>
        </div>
      ) : null}

      <ol className="mt-5 space-y-5">
        {timeline.map((step, idx) => {
          const Icon = STAGE_ICONS[step.status];
          const isLast = idx === timeline.length - 1;
          return (
            <li key={step.status} className="relative flex gap-4">
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-9 bottom-[-20px] left-[17px] w-[2px]",
                    step.completed ? "bg-primary" : "bg-border",
                  )}
                />
              ) : null}

              <div
                className={cn(
                  "relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border",
                  step.completed && !step.current && "border-primary bg-primary text-primary-foreground",
                  step.current && "border-accent bg-accent text-accent-foreground",
                  !step.completed && !step.current && "border-border-strong bg-background text-subtle-foreground",
                )}
              >
                {step.completed && !step.current ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Icon className="h-4 w-4" aria-hidden={true} />
                )}
              </div>

              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      step.completed || step.current
                        ? "text-foreground"
                        : "text-subtle-foreground",
                    )}
                  >
                    {STAGE_TITLES[step.status]}
                  </p>
                  {step.timestamp ? (
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {formatDateTime(step.timestamp)}
                    </span>
                  ) : !step.completed ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-subtle-foreground">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Upcoming
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {step.description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
