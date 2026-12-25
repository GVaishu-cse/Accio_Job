import { describe, expect, it } from "vitest";
import {
  formatAllergenLabel,
  formatInr,
  formatOpenHours,
  formatPriceBand,
  formatRelativeTimeLeft,
} from "@/lib/formatters";
import {
  addressFormSchema,
  evaluatePasswordStrength,
  loginFormSchema,
  registerFormSchema,
} from "@/lib/validators";

describe("formatters", () => {
  it("formats INR values using Indian grouping without float rounding", () => {
    expect(formatInr("0.00")).toBe("₹0.00");
    expect(formatInr("686.00")).toBe("₹686.00");
    expect(formatInr("2000.01")).toBe("₹2,000.01");
    expect(formatInr("125430.5")).toBe("₹1,25,430.50");
  });

  it("formats price bands and open hours", () => {
    expect(formatPriceBand(2)).toBe("₹₹");
    expect(formatOpenHours({ raw: "10:00-23:00" })).toBe("10:00-23:00");
    expect(formatOpenHours({ open: "09:00", close: "22:00" })).toBe("09:00 – 22:00");
    expect(formatOpenHours(null)).toBe("Hours unavailable");
  });

  it("formats allergen labels and expiry countdown", () => {
    expect(formatAllergenLabel("tree_nut")).toBe("Tree Nut");
    const target = new Date(1000 * 125).toISOString();
    expect(formatRelativeTimeLeft(target, 0)).toBe("2:05");
    expect(formatRelativeTimeLeft(target, 200_000)).toBe("0:00");
  });
});

describe("validators", () => {
  it("validates login and register schemas", () => {
    expect(loginFormSchema.safeParse({ email: "bad", password: "" }).success).toBe(false);
    expect(
      loginFormSchema.safeParse({ email: "a@example.com", password: "secret" }).success,
    ).toBe(true);

    expect(
      registerFormSchema.safeParse({
        fullName: "Aarav",
        email: "aarav@example.com",
        password: "weak",
      }).success,
    ).toBe(false);

    const strong = evaluatePasswordStrength("StrongPass1!");
    expect(strong.score).toBe(5);
    expect(strong.label).toBe("Excellent");
  });

  it("enforces Indian 6-digit PIN code and paired coordinates", () => {
    const base = {
      label: "HOME" as const,
      recipientName: "Aarav Sharma",
      phoneNumber: "9876543210",
      addressLine1: "12 MG Road",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
    };

    expect(addressFormSchema.safeParse({ ...base, postalCode: "56001" }).success).toBe(false);
    expect(addressFormSchema.safeParse({ ...base, postalCode: "560038" }).success).toBe(true);
    expect(
      addressFormSchema.safeParse({
        ...base,
        postalCode: "560038",
        latitude: 12.97,
      }).success,
    ).toBe(false);
  });
});
