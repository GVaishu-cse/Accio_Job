/**
 * Decimal-safe monetary pricing service backed by BigInt minor units (paise).
 * Zero IEEE-754 floating-point arithmetic is used in financial calculations.
 *
 * Phase 3 scope strictly computes:
 * - item subtotal = unitPrice × quantity
 * - cart subtotal = sum of item subtotals
 * - item count = sum of quantities
 * No taxes, delivery fees, platform charges, or discounts are invented here.
 */

export type DecimalInput =
  | string
  | number
  | { toFixed(digits?: number): string; toString(): string };

export interface PricedLineItemInput {
  id: string;
  dishId: string;
  quantity: number;
  unitPrice: DecimalInput;
}

export interface PricedLineItem {
  id: string;
  dishId: string;
  quantity: number;
  unitPrice: string;
  subtotal: string;
}

export interface OrderPricingSummary {
  items: PricedLineItem[];
  subtotal: string;
  deliveryFee: string;
  platformFee: string;
  tax: string;
  discount: string;
  total: string;
  currency: "INR";
  itemCount: number;
  highValueThreshold: string;
  requiresHighValueApproval: boolean;
}

const DECIMAL_MONEY_REGEX = /^(\d+)(?:\.(\d+))?$/;

/**
 * Parses a non-negative monetary amount into exact integer minor units (10^-2).
 */
export function decimalToPaise(value: DecimalInput): bigint {
  const raw =
    typeof value === "number"
      ? value.toString()
      : typeof value === "string"
        ? value.trim()
        : value.toString().trim();

  const match = DECIMAL_MONEY_REGEX.exec(raw);
  if (!match) {
    throw new Error(`Invalid non-negative monetary value: "${raw}"`);
  }

  const whole = match[1] ?? "0";
  const fractionRaw = match[2] ?? "";

  if (fractionRaw.length > 2) {
    const extra = fractionRaw.slice(2);
    if (!/^0+$/.test(extra)) {
      throw new Error(
        `Monetary value "${raw}" exceeds supported 2-decimal precision`,
      );
    }
  }

  const fraction = fractionRaw.slice(0, 2).padEnd(2, "0");
  return BigInt(whole) * 100n + BigInt(fraction);
}

/**
 * Formats integer minor units (paise) into a fixed 2-decimal string (e.g. "343.00").
 */
export function paiseToDecimalString(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const whole = abs / 100n;
  const fraction = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${fraction}`;
}

export function multiplyPaiseByQuantity(
  unitPricePaise: bigint,
  quantity: number,
): bigint {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error(`Quantity must be a positive integer, received ${quantity}`);
  }
  return unitPricePaise * BigInt(quantity);
}

export interface CartPricingSummary {
  items: PricedLineItem[];
  subtotal: string;
  itemCount: number;
}

export class PricingService {
  private readonly highValueThresholdPaise: bigint;

  constructor(highValueThreshold: DecimalInput = "2000.00") {
    this.highValueThresholdPaise = decimalToPaise(highValueThreshold);
  }

  calculateItemSubtotal(unitPrice: DecimalInput, quantity: number): string {
    const unitPaise = decimalToPaise(unitPrice);
    const subtotalPaise = multiplyPaiseByQuantity(unitPaise, quantity);
    return paiseToDecimalString(subtotalPaise);
  }

  calculateCartPricing(items: readonly PricedLineItemInput[]): CartPricingSummary {
    let totalPaise = 0n;
    let itemCount = 0;

    const pricedItems: PricedLineItem[] = items.map((item) => {
      const unitPaise = decimalToPaise(item.unitPrice);
      const subtotalPaise = multiplyPaiseByQuantity(unitPaise, item.quantity);
      totalPaise += subtotalPaise;
      itemCount += item.quantity;

      return {
        id: item.id,
        dishId: item.dishId,
        quantity: item.quantity,
        unitPrice: paiseToDecimalString(unitPaise),
        subtotal: paiseToDecimalString(subtotalPaise),
      };
    });

    return {
      items: pricedItems,
      subtotal: paiseToDecimalString(totalPaise),
      itemCount,
    };
  }

  /**
   * Computes full order pricing using exact BigInt paise arithmetic.
   * No taxes, delivery fees, platform fees, or discounts are invented —
   * unconfigured components are explicitly "0.00".
   * Orders STRICTLY above the threshold (default > ₹2,000.00) require explicit approval.
   */
  calculateOrderPricing(items: readonly PricedLineItemInput[]): OrderPricingSummary {
    const cartSummary = this.calculateCartPricing(items);
    const subtotalPaise = decimalToPaise(cartSummary.subtotal);
    const deliveryFeePaise = 0n;
    const platformFeePaise = 0n;
    const taxPaise = 0n;
    const discountPaise = 0n;
    const totalPaise =
      subtotalPaise + deliveryFeePaise + platformFeePaise + taxPaise - discountPaise;

    return {
      items: cartSummary.items,
      subtotal: paiseToDecimalString(subtotalPaise),
      deliveryFee: paiseToDecimalString(deliveryFeePaise),
      platformFee: paiseToDecimalString(platformFeePaise),
      tax: paiseToDecimalString(taxPaise),
      discount: paiseToDecimalString(discountPaise),
      total: paiseToDecimalString(totalPaise),
      currency: "INR",
      itemCount: cartSummary.itemCount,
      highValueThreshold: paiseToDecimalString(this.highValueThresholdPaise),
      requiresHighValueApproval: totalPaise > this.highValueThresholdPaise,
    };
  }
}
