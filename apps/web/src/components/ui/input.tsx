import React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, hasError = false, type = "text", ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      aria-invalid={hasError || undefined}
      className={cn(
        "h-11 w-full rounded-md border bg-surface px-3.5 text-sm text-foreground placeholder:text-subtle-foreground transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/25 disabled:cursor-not-allowed disabled:bg-[var(--tg-disabled-bg)] disabled:text-[var(--tg-disabled)]",
        hasError ? "border-error focus-visible:border-error" : "border-border-strong",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }
>(({ className, hasError = false, ...props }, ref) => (
  <textarea
    ref={ref}
    aria-invalid={hasError || undefined}
    className={cn(
      "min-h-[88px] w-full rounded-md border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-subtle-foreground transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/25 disabled:cursor-not-allowed disabled:bg-[var(--tg-disabled-bg)]",
      hasError ? "border-error focus-visible:border-error" : "border-border-strong",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { hasError?: boolean }
>(({ className, hasError = false, children, ...props }, ref) => (
  <select
    ref={ref}
    aria-invalid={hasError || undefined}
    className={cn(
      "h-11 w-full rounded-md border bg-surface px-3.5 text-sm text-foreground transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/25 disabled:cursor-not-allowed disabled:bg-[var(--tg-disabled-bg)]",
      hasError ? "border-error" : "border-border-strong",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

export function FieldLabel({
  htmlFor,
  children,
  required,
  className,
}: {
  htmlFor: string;
  children: React.ReactNode;
  required?: boolean;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn("mb-1.5 block text-xs font-semibold tracking-wide text-foreground", className)}
    >
      {children}
      {required ? <span className="ml-0.5 text-error" aria-hidden="true">*</span> : null}
    </label>
  );
}

export function FieldError({ message, id }: { message?: string | null; id?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs font-medium text-error">
      {message}
    </p>
  );
}
