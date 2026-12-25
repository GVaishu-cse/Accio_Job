import { cva, type VariantProps } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-sans text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50 active:scale-[0.985] cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:bg-primary-hover shadow-[var(--tg-shadow-xs)]",
        accent:
          "bg-accent text-accent-foreground hover:bg-accent-hover shadow-[var(--tg-shadow-xs)]",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary-hover border border-border",
        outline:
          "border border-border-strong bg-transparent text-foreground hover:bg-surface-muted",
        ghost: "bg-transparent text-foreground hover:bg-surface-muted",
        danger:
          "bg-error text-white hover:bg-error/90 shadow-[var(--tg-shadow-xs)]",
      },
      size: {
        sm: "h-9 px-3.5 text-xs",
        md: "h-10.5 px-5 text-sm",
        lg: "h-12 px-7 text-[15px]",
        icon: "h-10 w-10 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
