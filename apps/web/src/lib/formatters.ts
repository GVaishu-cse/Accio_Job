import type { OpenHours, OrderStatus } from "@/types/api";

/**
 * Format a backend decimal string (e.g. "686.00") as INR without floating-point math.
 */
export function formatInr(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") {
    return "₹0.00";
  }
  const raw = typeof amount === "number" ? amount.toFixed(2) : String(amount).trim();
  const negative = raw.startsWith("-");
  const clean = negative ? raw.slice(1) : raw;
  const parts = clean.split(".");
  const intPart = parts[0] ?? "0";
  const decPart = (parts[1] ?? "00").padEnd(2, "0").slice(0, 2);

  // Indian numbering system grouping (last 3 digits, then pairs)
  let formattedInt = intPart;
  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    formattedInt = `${rest},${lastThree}`;
  }

  return `${negative ? "-" : ""}₹${formattedInt}.${decPart}`;
}

export function formatPriceBand(band: number): string {
  const clamped = Math.max(1, Math.min(4, Math.round(band)));
  return "₹".repeat(clamped);
}

export function formatRating(rating: string | number): string {
  const num = Number(rating);
  if (Number.isNaN(num)) return "—";
  return num.toFixed(1);
}

export function formatOpenHours(openHours: OpenHours | null | undefined): string {
  if (!openHours) return "Hours unavailable";
  if (typeof openHours.raw === "string" && openHours.raw.trim()) {
    return openHours.raw;
  }
  if (typeof openHours.open === "string" && typeof openHours.close === "string") {
    return `${openHours.open} – ${openHours.close}`;
  }
  return "Hours unavailable";
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatRelativeTimeLeft(isoExpiresAt: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((new Date(isoExpiresAt).getTime() - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatAllergenLabel(allergen: string): string {
  return allergen
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: "neutral" | "info" | "warning" | "success" | "error" }
> = {
  PLACED: { label: "Placed", tone: "info" },
  ACCEPTED: { label: "Accepted", tone: "info" },
  PREPARING: { label: "Preparing", tone: "warning" },
  OUT_FOR_DELIVERY: { label: "Out for delivery", tone: "warning" },
  DELIVERED: { label: "Delivered", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "error" },
};
