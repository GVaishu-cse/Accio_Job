import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  tone?: "dark" | "light";
  showMarkOnly?: boolean;
}

export function BrandMark({
  className,
  tone = "dark",
}: {
  className?: string;
  tone?: "dark" | "light";
}) {
  const stroke = tone === "light" ? "#faf7f0" : "#1a3a2f";
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={cn("h-7 w-7 shrink-0", className)}
    >
      <path
        d="M7 23c0-6.075 4.925-11 11-11s11 4.925 11 11H7Z"
        stroke={stroke}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 27h27"
        stroke={stroke}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="18" cy="8.5" r="2.2" fill="#c95d24" />
      <path
        d="M18 3.2v1.6M24.2 5.6l-1.2 1.2M11.8 5.6l1.2 1.2"
        stroke="#c95d24"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BrandLogo({
  className,
  size = "md",
  tone = "dark",
  showMarkOnly = false,
}: BrandLogoProps) {
  const markSize =
    size === "sm" ? "h-6 w-6" : size === "lg" ? "h-9 w-9" : "h-7 w-7";
  const textSize =
    size === "sm" ? "text-xs tracking-[0.2em]" : size === "lg" ? "text-base tracking-[0.22em]" : "text-[13px] tracking-[0.22em]";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <BrandMark className={markSize} tone={tone} />
      {!showMarkOnly ? (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "font-sans font-bold uppercase whitespace-nowrap",
              textSize,
              tone === "light" ? "text-primary-foreground" : "text-primary",
            )}
          >
            Twiggy Genie
          </span>
        </span>
      ) : null}
    </span>
  );
}
