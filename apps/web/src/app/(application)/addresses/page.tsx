"use client";

import React, { useState } from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { ProtectedRoute } from "@/components/feedback/protected-route";
import { EmptyState, ErrorState, Skeleton } from "@/components/feedback/states";
import { AddressFormDialog } from "@/components/profile/address-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAddresses } from "@/hooks/use-addresses";
import { ApiError } from "@/lib/api-client";
import { useToast } from "@/providers/toast-provider";
import type { SafeAddress } from "@/types/api";

function AddressesContent() {
  const {
    addresses,
    isLoading,
    error,
    refresh,
    createAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
  } = useAddresses();
  const { notify } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SafeAddress | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleSetDefault(id: string) {
    setBusyId(id);
    try {
      await setDefaultAddress(id);
      notify({ tone: "success", title: "Default address updated" });
    } catch (err) {
      notify({
        tone: "error",
        title: "Update failed",
        description: err instanceof ApiError ? err.message : "Please try again.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    try {
      await deleteAddress(id);
      notify({ tone: "info", title: "Address removed" });
    } catch (err) {
      notify({
        tone: "error",
        title: "Could not delete address",
        description: err instanceof ApiError ? err.message : "Please try again.",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Account
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium text-foreground sm:text-4xl">
            Delivery addresses
          </h1>
        </div>
        <Button
          size="md"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add address
        </Button>
      </div>

      <div className="mt-8">
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-44 rounded-lg" />
            <Skeleton className="h-44 rounded-lg" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void refresh()} />
        ) : addresses.length === 0 ? (
          <EmptyState
            icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
            title="No saved addresses"
            description="Save a home or work address for faster checkout previews."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add your first address
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {addresses.map((addr) => (
              <article
                key={addr.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-primary">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {addr.label}
                      </span>
                      {addr.isDefault ? <Badge tone="success">Default</Badge> : null}
                    </div>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-foreground">
                    {addr.recipientName}
                  </p>
                  <p className="text-xs text-muted-foreground">{addr.phoneNumber}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {addr.addressLine1}
                    {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                    {addr.landmark ? ` (${addr.landmark})` : ""}
                    <br />
                    {addr.city}, {addr.state} {addr.postalCode}, {addr.country}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-3.5">
                  {!addr.isDefault ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === addr.id}
                      onClick={() => void handleSetDefault(addr.id)}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      Set default
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditing(addr);
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyId === addr.id}
                    onClick={() => void handleDelete(addr.id)}
                    className="ml-auto text-error hover:bg-error-soft hover:text-error"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <AddressFormDialog
        open={dialogOpen}
        editing={editing}
        onClose={() => {
          setDialogOpen(false);
          setEditing(null);
        }}
        onSubmit={async (input) => {
          if (editing) {
            await updateAddress(editing.id, input);
            notify({ tone: "success", title: "Address updated" });
          } else {
            await createAddress(input);
            notify({ tone: "success", title: "Address added" });
          }
        }}
      />
    </div>
  );
}

export default function AddressesPage() {
  return (
    <ProtectedRoute>
      <AddressesContent />
    </ProtectedRoute>
  );
}
