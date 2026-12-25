import { createHash, randomBytes } from "node:crypto";

/**
 * Generates a cryptographically secure, unguessable confirmation ID.
 * Raw value is returned ONCE to the authenticated preview caller and NEVER stored or logged.
 */
export function generateConfirmationId(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Computes the SHA-256 hex digest stored in `order_confirmations.confirmation_id_hash`.
 */
export function hashConfirmationId(rawConfirmationId: string): string {
  return createHash("sha256").update(rawConfirmationId).digest("hex");
}

/**
 * Generates a human-readable order number (e.g. TG-20261225-A1B2C3D4).
 */
export function generateOrderNumber(now = new Date()): string {
  const y = now.getUTCFullYear().toString();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return `TG-${y}${m}${d}-${suffix}`;
}
