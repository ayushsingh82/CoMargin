import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="4 4 56 56" aria-hidden className={cn("size-6 shrink-0", className)}>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="var(--primary)" />
      <path d="M16 16h24v10H26v14H16z" fill="#fff" />
      <path d="M48 48H24V38h14V24h10z" fill="#fff" opacity="0.65" />
    </svg>
  );
}

const mark = { sm: undefined, md: "size-7", lg: "size-8 sm:size-9" };
const text = { sm: "text-[15px]", md: "text-[17px]", lg: "text-[19px] sm:text-[22px]" };

export function Logo({
  className,
  compact,
  size = "sm",
}: {
  className?: string;
  compact?: boolean;
  /** "md" is the terminal header, "lg" the landing navbar. */
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-foreground", className)}>
      <LogoMark className={mark[size]} />
      {!compact && (
        <span
          className={cn(
            "font-semibold tracking-[-0.02em]",
            text[size],
          )}
        >
          {site.name}
        </span>
      )}
    </span>
  );
}
