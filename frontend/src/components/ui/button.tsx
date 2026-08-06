import { type ButtonHTMLAttributes, forwardRef } from "react";

type Variant = "primary" | "secondary" | "ghost";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: "bg-neutral-900 text-white hover:bg-neutral-700",
  secondary: "bg-white text-neutral-900 border border-neutral-300 hover:bg-neutral-50",
  ghost: "bg-transparent text-neutral-700 hover:bg-neutral-100",
};

/**
 * Base button used across the app. Add new variants here rather than
 * one-off className overrides at call sites — that's the "no duplicated
 * logic" rule from the project spec in practice.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", className = "", disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled}
      className={`inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium
        transition-colors focus-visible:outline-none focus-visible:ring-2
        focus-visible:ring-neutral-900 focus-visible:ring-offset-2
        disabled:pointer-events-none disabled:opacity-50
        ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  ),
);

Button.displayName = "Button";
