const base =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50";

const variants = {
  primary: "bg-accent text-white hover:bg-accent-hover",
  secondary: "border border-border bg-surface hover:bg-muted-surface",
} as const;

export function buttonStyles(variant: keyof typeof variants = "primary") {
  return `${base} ${variants[variant]}`;
}
