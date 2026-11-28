import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost";
type Size = "default" | "large";
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> { children: ReactNode; href?: string; variant?: Variant; size?: Size; }

const variants: Record<Variant, string> = {
  primary: "border-bronze bg-bronze text-white hover:border-bronze-dark hover:bg-bronze-dark",
  secondary: "border-brown/25 bg-transparent text-brown hover:border-brown hover:bg-brown hover:text-white",
  ghost: "border-transparent bg-transparent text-current hover:border-current/20",
};
const sizes: Record<Size, string> = { default: "min-h-11 px-5 py-2.5 text-sm", large: "min-h-14 px-7 py-3 text-sm" };

export function Button({ children, href, variant = "primary", size = "default", className, type = "button", ...props }: Props) {
  const classes = cn("inline-flex items-center justify-center border font-semibold tracking-wide transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bronze", variants[variant], sizes[size], className);
  if (href) return <Link href={href} className={classes}>{children}</Link>;
  return <button type={type} className={classes} {...props}>{children}</button>;
}
