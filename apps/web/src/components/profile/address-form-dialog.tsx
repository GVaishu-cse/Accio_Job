"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FieldError, FieldLabel, Input, Select } from "@/components/ui/input";
import type { AddressMutationInput } from "@/hooks/use-addresses";
import { ApiError } from "@/lib/api-client";
import { SUPPORTED_CITIES } from "@/lib/constants";
import { addressFormSchema } from "@/lib/validators";
import type { AddressLabel, SafeAddress } from "@/types/api";

interface AddressFormDialogProps {
  open: boolean;
  onClose: () => void;
  editing?: SafeAddress | null;
  onSubmit: (input: AddressMutationInput) => Promise<void>;
}

export function AddressFormDialog({
  open,
  onClose,
  editing,
  onSubmit,
}: AddressFormDialogProps) {
  const [label, setLabel] = useState<AddressLabel>("HOME");
  const [recipientName, setRecipientName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [state, setState] = useState("Karnataka");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("India");
  const [isDefault, setIsDefault] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError(null);
    if (editing) {
      setLabel(editing.label);
      setRecipientName(editing.recipientName);
      setPhoneNumber(editing.phoneNumber);
      setAddressLine1(editing.addressLine1);
      setAddressLine2(editing.addressLine2 ?? "");
      setLandmark(editing.landmark ?? "");
      setCity(editing.city);
      setState(editing.state);
      setPostalCode(editing.postalCode);
      setCountry(editing.country);
      setIsDefault(editing.isDefault);
    } else {
      setLabel("HOME");
      setRecipientName("");
      setPhoneNumber("");
      setAddressLine1("");
      setAddressLine2("");
      setLandmark("");
      setCity("Bengaluru");
      setState("Karnataka");
      setPostalCode("");
      setCountry("India");
      setIsDefault(false);
    }
  }, [open, editing]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setSubmitError(null);

    const parsed = addressFormSchema.safeParse({
      label,
      recipientName,
      phoneNumber,
      addressLine1,
      addressLine2: addressLine2.trim() || null,
      landmark: landmark.trim() || null,
      city,
      state,
      postalCode,
      country,
      isDefault,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setSaving(true);
    try {
      await onSubmit(parsed.data);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Could not save address. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? "Edit delivery address" : "Add delivery address"}
      description="Indian addresses require a valid 6-digit PIN code."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError ? (
          <div
            role="alert"
            className="rounded-md border border-error/30 bg-error-soft px-3.5 py-2.5 text-xs text-error"
          >
            {submitError}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="addr-label" required>
              Label
            </FieldLabel>
            <Select
              id="addr-label"
              value={label}
              onChange={(e) => setLabel(e.target.value as AddressLabel)}
            >
              <option value="HOME">Home</option>
              <option value="WORK">Work</option>
              <option value="OTHER">Other</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="addr-phone" required>
              Phone number
            </FieldLabel>
            <Input
              id="addr-phone"
              type="tel"
              placeholder="9876543210"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              hasError={Boolean(errors.phoneNumber)}
            />
            <FieldError message={errors.phoneNumber} />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="addr-recipient" required>
            Recipient name
          </FieldLabel>
          <Input
            id="addr-recipient"
            placeholder="Full name"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            hasError={Boolean(errors.recipientName)}
          />
          <FieldError message={errors.recipientName} />
        </div>

        <div>
          <FieldLabel htmlFor="addr-line1" required>
            Address line 1
          </FieldLabel>
          <Input
            id="addr-line1"
            placeholder="Flat, house number, street"
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
            hasError={Boolean(errors.addressLine1)}
          />
          <FieldError message={errors.addressLine1} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="addr-line2">Area / Apt (optional)</FieldLabel>
            <Input
              id="addr-line2"
              placeholder="Indiranagar"
              value={addressLine2}
              onChange={(e) => setAddressLine2(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="addr-landmark">Landmark (optional)</FieldLabel>
            <Input
              id="addr-landmark"
              placeholder="Near metro station"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="addr-city" required>
              City
            </FieldLabel>
            <Input
              id="addr-city"
              list="tg-city-suggestions"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              hasError={Boolean(errors.city)}
            />
            <datalist id="tg-city-suggestions">
              {SUPPORTED_CITIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <FieldError message={errors.city} />
          </div>
          <div>
            <FieldLabel htmlFor="addr-state" required>
              State
            </FieldLabel>
            <Input
              id="addr-state"
              value={state}
              onChange={(e) => setState(e.target.value)}
              hasError={Boolean(errors.state)}
            />
            <FieldError message={errors.state} />
          </div>
          <div>
            <FieldLabel htmlFor="addr-pin" required>
              PIN / Postal code
            </FieldLabel>
            <Input
              id="addr-pin"
              placeholder="560038"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              hasError={Boolean(errors.postalCode)}
            />
            <FieldError message={errors.postalCode} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="w-40">
            <FieldLabel htmlFor="addr-country">Country</FieldLabel>
            <Input
              id="addr-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />
          </div>
          <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Set as default address
          </label>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border pt-4">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" isLoading={saving}>
            {editing ? "Save changes" : "Save address"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
