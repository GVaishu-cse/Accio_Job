import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/branding/brand-logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      <div className="relative hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:col-span-5 lg:flex">
        <Link href="/" aria-label="Back to Twiggy Genie home">
          <BrandLogo tone="light" size="md" />
        </Link>
        <div className="max-w-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-soft/80">
            Personal Food Concierge
          </p>
          <h1 className="mt-4 font-display text-4xl leading-tight font-medium">
            Dining tailored to how you actually eat.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-primary-foreground/80">
            Set your dietary preferences and allergen exclusions once. Every menu browse,
            cart addition, and checkout preview enforces them on the server.
          </p>
        </div>
        <p className="text-xs text-primary-foreground/60">
          Serving Bengaluru · Chennai · Delhi · Hyderabad · Mumbai · Pune
        </p>
      </div>
      <div className="flex flex-col bg-background lg:col-span-7">
        <div className="flex items-center justify-between border-b border-border px-6 py-4 lg:hidden">
          <Link href="/" aria-label="Back to Twiggy Genie home">
            <BrandLogo size="sm" />
          </Link>
          <Link href="/discover" className="text-xs font-semibold text-primary">
            Explore menus
          </Link>
        </div>
        <main id="main-content" className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}
