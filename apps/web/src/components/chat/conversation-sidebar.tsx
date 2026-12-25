"use client";

import React from "react";
import {
  MessageSquarePlus,
  PanelLeftClose,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/branding/brand-logo";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/feedback/states";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { ConversationSummary } from "@/types/chat";

interface ConversationSidebarProps {
  conversations: ConversationSummary[];
  activeId: string | null;
  isLoading: boolean;
  error: string | null;
  isOpenDesktop: boolean;
  isOpenMobile: boolean;
  onCloseDesktop: () => void;
  onCloseMobile: () => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

function SidebarInner({
  conversations,
  activeId,
  isLoading,
  error,
  onNew,
  onSelect,
  onDelete,
  headerAction,
}: {
  conversations: ConversationSummary[];
  activeId: string | null;
  isLoading: boolean;
  error: string | null;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  headerAction: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border p-4">
        <div className="flex items-center gap-2">
          <BrandMark className="h-5 w-5" />
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
            Genie
          </span>
        </div>
        {headerAction}
      </div>

      <div className="p-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full justify-start"
          onClick={onNew}
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          New conversation
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3">
        <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-subtle-foreground">
          Recent threads
        </p>

        {isLoading ? (
          <div className="space-y-2 px-1">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : error ? (
          <p className="px-2 text-xs text-error">{error}</p>
        ) : conversations.length === 0 ? (
          <p className="px-2 text-xs leading-relaxed text-muted-foreground">
            Your saved conversations with Genie will appear here.
          </p>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conv) => {
              const active = conv.id === activeId;
              return (
                <li
                  key={conv.id}
                  className={cn(
                    "group flex items-center gap-1 rounded-md border px-2 py-2 transition",
                    active
                      ? "border-primary/25 bg-primary-soft/75 text-primary"
                      : "border-transparent hover:bg-surface",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(conv.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p
                      className={cn(
                        "truncate text-xs font-semibold",
                        active ? "text-primary" : "text-foreground",
                      )}
                    >
                      {conv.title}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-subtle-foreground">
                      {formatDateTime(conv.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(conv.id)}
                    aria-label={`Delete conversation ${conv.title}`}
                    className="rounded p-1 text-subtle-foreground opacity-60 transition hover:bg-error-soft hover:text-error hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-border p-4 text-[11px] leading-relaxed text-muted-foreground">
        <p className="flex items-center gap-1.5 font-semibold text-primary">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          MCP-enforced safety
        </p>
        <p className="mt-1">
          All tool calls route through the authenticated remote MCP server using your
          saved dietary profile.
        </p>
      </div>
    </div>
  );
}

export function ConversationSidebar(props: ConversationSidebarProps) {
  return (
    <>
      {props.isOpenDesktop ? (
        <aside
          aria-label="Conversation history"
          className="hidden w-72 shrink-0 flex-col border-r border-border bg-surface-muted/55 md:flex"
        >
          <SidebarInner
            conversations={props.conversations}
            activeId={props.activeId}
            isLoading={props.isLoading}
            error={props.error}
            onNew={props.onNew}
            onSelect={props.onSelect}
            onDelete={props.onDelete}
            headerAction={
              <button
                type="button"
                onClick={props.onCloseDesktop}
                aria-label="Collapse conversation sidebar"
                className="rounded p-1 text-muted-foreground hover:bg-surface hover:text-foreground"
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              </button>
            }
          />
        </aside>
      ) : null}

      {props.isOpenMobile ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-surface-ink/50"
            aria-hidden="true"
            onClick={props.onCloseMobile}
          />
          <aside
            aria-label="Mobile conversation history"
            className="relative z-10 h-full w-72 max-w-[82vw] border-r border-border-strong bg-surface shadow-[var(--tg-shadow-lg)]"
          >
            <SidebarInner
              conversations={props.conversations}
              activeId={props.activeId}
              isLoading={props.isLoading}
              error={props.error}
              onNew={() => {
                props.onNew();
                props.onCloseMobile();
              }}
              onSelect={(id) => {
                props.onSelect(id);
                props.onCloseMobile();
              }}
              onDelete={props.onDelete}
              headerAction={
                <button
                  type="button"
                  onClick={props.onCloseMobile}
                  aria-label="Close conversation drawer"
                  className="rounded p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              }
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
