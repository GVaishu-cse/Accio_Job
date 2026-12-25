"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel, Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { evaluatePasswordStrength, registerFormSchema } from "@/lib/validators";
import { useToast } from "@/providers/toast-provider";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const { notify } = useToast();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const strength = evaluatePasswordStrength(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = registerFormSchema.safeParse({
      fullName,
      email,
      phoneNumber: phoneNumber.trim() || undefined,
      password,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!next[key]) next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        password: parsed.data.password,
        phoneNumber: parsed.data.phoneNumber || null,
      });
      notify({
        tone: "success",
        title: "Account created",
        description: "Let's personalize your dietary preferences next.",
      });
      router.push("/onboarding");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Unable to create your account. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
        Get started
      </p>
      <h2 className="mt-2 font-display text-3xl font-medium text-foreground">
        Create your account
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Takes under a minute. Next, you&apos;ll choose your dietary rules and allergens.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
        {formError ? (
          <div
            role="alert"
            className="rounded-md border border-error/30 bg-error-soft px-4 py-3 text-sm text-error"
          >
            {formError}
          </div>
        ) : null}

        <div>
          <FieldLabel htmlFor="reg-name" required>
            Full name
          </FieldLabel>
          <Input
            id="reg-name"
            autoComplete="name"
            placeholder="Aarav Sharma"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            hasError={Boolean(fieldErrors.fullName)}
          />
          <FieldError message={fieldErrors.fullName} />
        </div>

        <div>
          <FieldLabel htmlFor="reg-email" required>
            Email address
          </FieldLabel>
          <Input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="aarav@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            hasError={Boolean(fieldErrors.email)}
          />
          <FieldError message={fieldErrors.email} />
        </div>

        <div>
          <FieldLabel htmlFor="reg-phone">Phone number (optional)</FieldLabel>
          <Input
            id="reg-phone"
            type="tel"
            autoComplete="tel"
            placeholder="9876543210"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            hasError={Boolean(fieldErrors.phoneNumber)}
          />
          <FieldError message={fieldErrors.phoneNumber} />
        </div>

        <div>
          <FieldLabel htmlFor="reg-password" required>
            Password
          </FieldLabel>
          <div className="relative">
            <Input
              id="reg-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hasError={Boolean(fieldErrors.password)}
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <FieldError message={fieldErrors.password} />

          {password.length > 0 ? (
            <div className="mt-3 space-y-2 rounded-md border border-border bg-surface-muted/60 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Password strength</span>
                <span className="font-semibold text-foreground">{strength.label}</span>
              </div>
              <div className="flex gap-1" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-1.5 flex-1 rounded-full transition-colors",
                      i <= strength.score
                        ? strength.score <= 2
                          ? "bg-error"
                          : strength.score <= 3
                            ? "bg-warning"
                            : "bg-success"
                        : "bg-border",
                    )}
                  />
                ))}
              </div>
              <ul className="grid grid-cols-2 gap-1 text-[11px] text-muted-foreground">
                {[
                  ["8+ characters", strength.checks.length],
                  ["Uppercase", strength.checks.upper],
                  ["Lowercase", strength.checks.lower],
                  ["Number & symbol", strength.checks.digit && strength.checks.special],
                ].map(([label, ok]) => (
                  <li
                    key={String(label)}
                    className={cn("inline-flex items-center gap-1", ok && "text-success font-medium")}
                  >
                    <Check className={cn("h-3 w-3", ok ? "opacity-100" : "opacity-25")} />
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <Button type="submit" size="lg" isLoading={isSubmitting} className="w-full">
          Create account & continue
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
