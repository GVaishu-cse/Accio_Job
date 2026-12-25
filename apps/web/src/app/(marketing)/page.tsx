import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ReceiptIndianRupee,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { FadeIn, RevealSection } from "@/components/animation/motion-primitives";
import { LiveRestaurantShowcase } from "@/components/restaurant/live-showcase";
import { buttonVariants } from "@/components/ui/button-variants";
import { SUPPORTED_CITIES } from "@/lib/constants";

export const dynamic = "force-dynamic";

const EXAMPLE_PROMPTS = [
  "Find spicy vegetarian South Indian food under ₹300 in Bengaluru.",
  "Show Jain-friendly dinners open right now in Mumbai.",
  "Browse biryani kitchens in Hyderabad without peanut allergens.",
];

const HOW_IT_WORKS = [
  {
    num: "01",
    title: "Tell Genie what you feel like eating",
    body: "Describe a cuisine, city, spice level, or budget in plain language — or browse curated menus directly with dietary filters.",
  },
  {
    num: "02",
    title: "Discover suitable restaurants and dishes",
    body: "Every listing comes directly from our live catalog. Server-side rules filter by your saved diet and recorded allergen exclusions.",
  },
  {
    num: "03",
    title: "Preview and confirm your order",
    body: "Review itemized decimal pricing, delivery address, and a time-limited confirmation before anything is placed.",
  },
];

const SAFETY_PILLARS = [
  {
    icon: UtensilsCrossed,
    title: "Dietary-aware discovery",
    body: "Dedicated support for Vegetarian, Jain, Eggetarian, and Non-Vegetarian profiles enforced in backend cart and checkout checks.",
  },
  {
    icon: ShieldCheck,
    title: "Allergen-aware filtering",
    body: "Recorded menu allergens are compared against your profile on every cart addition and preview. Missing metadata is never marked safe.",
  },
  {
    icon: ReceiptIndianRupee,
    title: "Transparent pricing",
    body: "Prices and subtotals are computed on the server using exact integer currency arithmetic with no fabricated fees.",
  },
  {
    icon: CheckCircle2,
    title: "Confirmation-based ordering",
    body: "Orders require an explicit, single-use confirmation ID — and a separate approval step for totals above ₹2,000.",
  },
];

export default function LandingPage() {
  return (
    <div className="canvas-editorial">
      {/* Asymmetrical Editorial Hero */}
      <section className="mx-auto max-w-[var(--tg-container-max)] px-4 pt-10 pb-16 sm:px-6 sm:pt-14 lg:px-8 lg:pt-16 lg:pb-24">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <FadeIn className="lg:col-span-7">
            <p className="inline-flex items-center gap-2 border-b border-accent/50 pb-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Editorial Food Discovery
            </p>
            <h1 className="mt-6 font-display text-[clamp(2.75rem,5.4vw,4.75rem)] leading-[1.04] font-medium tracking-[-0.025em] text-foreground">
              Your cravings.
              <br />
              <span className="italic text-primary">Understood.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Discover food you&apos;ll love across six Indian cities. Tell Genie what
              you want, and let dietary-aware discovery, honest pricing, and
              confirmation-first ordering do the rest.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href="/chat"
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                Ask Genie
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/discover"
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                Explore restaurants
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-6 text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-[0.14em] text-foreground">
                Six Cities
              </span>
              {SUPPORTED_CITIES.map((city) => (
                <Link
                  key={city}
                  href={`/discover?city=${encodeURIComponent(city)}`}
                  className="transition hover:text-primary hover:underline"
                >
                  {city}
                </Link>
              ))}
            </div>
          </FadeIn>

          <FadeIn delay={0.12} className="lg:col-span-5">
            <figure className="relative">
              <div className="overflow-hidden rounded-xl border border-border-strong bg-surface shadow-[var(--tg-shadow-lg)]">
                <Image
                  src="/images/hero-table.jpg"
                  alt="Crisp South Indian masala dosa with coconut-mint chutney, sambar, and tomato chutney on cream stoneware"
                  width={900}
                  height={1200}
                  priority
                  className="aspect-[3/4] w-full object-cover transition-transform duration-700 hover:scale-[1.02]"
                  sizes="(max-width: 1024px) 100vw, 42vw"
                />
              </div>
              <figcaption className="mt-3 flex items-center justify-between text-[11px] tracking-wide text-subtle-foreground">
                <span>Editorial culinary styling</span>
                <span className="font-medium text-primary">Twiggy Genie</span>
              </figcaption>
            </figure>
          </FadeIn>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="border-y border-border bg-surface/80 py-20"
      >
        <div className="mx-auto max-w-[var(--tg-container-max)] px-4 sm:px-6 lg:px-8">
          <RevealSection>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              How It Works
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              From a quiet craving to a confirmed order
            </h2>
          </RevealSection>

          <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {HOW_IT_WORKS.map((step, i) => (
              <RevealSection
                key={step.num}
                delay={i * 0.08}
                className="border-t border-border-strong pt-6"
              >
                <span className="font-display text-4xl font-normal text-primary/35 tabular-price">
                  {step.num}
                </span>
                <h3 className="mt-4 font-display text-xl font-medium text-foreground">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </RevealSection>
            ))}
          </div>
        </div>
      </section>

      {/* Live Restaurant Showcase (Server-Fetched from Real API) */}
      <LiveRestaurantShowcase />

      {/* Genie Concierge Introduction */}
      <section className="border-y border-border bg-primary text-primary-foreground">
        <div className="mx-auto max-w-[var(--tg-container-max)] px-4 py-20 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <RevealSection className="lg:col-span-5">
              <div className="overflow-hidden rounded-xl border border-white/15 shadow-[var(--tg-shadow-lg)]">
                <Image
                  src="/images/editorial-biryani.jpg"
                  alt="Steaming vegetable biryani served in a matte dark clay handi alongside cucumber raita"
                  width={960}
                  height={720}
                  className="aspect-[4/3] w-full object-cover"
                  sizes="(max-width: 1024px) 100vw, 40vw"
                />
              </div>
              <p className="mt-2.5 text-[11px] text-primary-foreground/60">
                Editorial dish study — not linked to a specific restaurant listing.
              </p>
            </RevealSection>

            <RevealSection delay={0.1} className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#f0b48d]">
                Meet Genie
              </p>
              <h2 className="mt-3 font-display text-3xl leading-tight font-medium sm:text-4xl">
                An ordering concierge that listens before it acts.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-primary-foreground/80 sm:text-base">
                The conversational Genie interface is styled and ready as a dedicated
                workspace. Live streaming tool orchestration connects in the next release;
                until then, every search, menu filter, cart update, and checkout preview
                is live across the app.
              </p>

              <div className="mt-7 space-y-2.5">
                {EXAMPLE_PROMPTS.map((prompt) => (
                  <div
                    key={prompt}
                    className="flex items-center justify-between gap-4 rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-sm text-primary-foreground/95"
                  >
                    <span>&ldquo;{prompt}&rdquo;</span>
                    <Sparkles className="h-4 w-4 shrink-0 text-[#f0b48d]" aria-hidden="true" />
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/chat"
                  className={buttonVariants({ variant: "accent", size: "md" })}
                >
                  Open Genie workspace
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-10.5 items-center justify-center rounded-md border border-white/30 px-5 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  Set dietary preferences
                </Link>
              </div>
            </RevealSection>
          </div>
        </div>
      </section>

      {/* Trust & Safety */}
      <section id="safety" className="mx-auto max-w-[var(--tg-container-max)] px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              Trust & Safety
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              Guardrails live in code, not just promises
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground lg:col-span-6">
            Dietary and allergen decisions are computed deterministically against your
            saved profile and recorded menu metadata. Please verify severe allergies
            directly with the restaurant — Twiggy Genie does not provide medical safety
            guarantees.
          </p>
        </div>

        <div className="mt-10 overflow-hidden rounded-xl border border-border">
          <Image
            src="/images/pantry-ingredients.jpg"
            alt="Overhead arrangement of whole green cardamom, saffron, star anise, curry leaves, lime, Kashmiri chilies, and basmati rice"
            width={1400}
            height={788}
            className="h-56 w-full object-cover sm:h-72"
            sizes="(max-width: 1280px) 100vw, 1280px"
          />
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {SAFETY_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-lg border border-border bg-surface p-5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-lg font-medium text-foreground">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {pillar.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
