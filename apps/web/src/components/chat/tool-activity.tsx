"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ToolActivityItem } from "@/types/chat";

export function ToolActivityList({ items }: { items: ToolActivityItem[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  if (items.length === 0) return null;

  return (
    <div
      aria-label="Tool execution activity"
      className="mb-3 flex flex-col gap-1.5"
    >
      {items.map((item) => {
        const isOpen = expandedId === item.id;
        return (
          <div
            key={item.id}
            className={cn(
              "rounded-md border px-3 py-2 text-xs transition-colors",
              item.status === "running" && "border-primary/25 bg-primary-soft/60 text-primary",
              item.status === "success" && "border-border bg-surface-muted/70 text-foreground",
              item.status === "error" && "border-error/25 bg-error-soft/70 text-error",
              item.status === "pending" && "border-border bg-surface text-muted-foreground",
            )}
          >
            <button
              type="button"
              onClick={() => setExpandedId(isOpen ? null : item.id)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="inline-flex min-w-0 items-center gap-2 font-medium">
                {item.status === "running" ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                ) : item.status === "success" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-error" aria-hidden="true" />
                )}
                <span className="truncate">
                  {item.status === "running"
                    ? item.label
                    : item.summary ?? item.toolName}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider opacity-70">
                {item.status}
                <ChevronDown
                  className={cn("h-3 w-3 transition-transform", isOpen && "rotate-180")}
                  aria-hidden="true"
                />
              </span>
            </button>
            {isOpen ? (
              <div className="mt-2 border-t border-border/70 pt-2 font-mono text-[11px] text-muted-foreground">
                <div>Tool: {item.toolName}</div>
                {item.summary ? <div className="mt-0.5">Summary: {item.summary}</div> : null}
                {item.errorCode ? (
                  <div className="mt-0.5 text-error">Code: {item.errorCode}</div>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
